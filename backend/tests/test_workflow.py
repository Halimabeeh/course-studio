import io
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
from app import db, main
from app import generation

TEACHING_TEXT = [
    "Artificial intelligence helps computers perform tasks that normally require human intelligence.",
    "Machine learning identifies patterns in examples and uses those patterns to make predictions.",
    "Training data should be representative of the situations in which a model will be used.",
    "A validation set helps developers compare models before evaluating the final system.",
    "Human review is important because an artificial intelligence system can make mistakes.",
    "Evaluation should measure accuracy and consider the impact of errors on real people.",
]


def teaching_pdf():
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject(
                {NameObject("/F1"): writer._add_object(font)}
            )
        }
    )
    stream = DecodedStreamObject()
    text = "BT /F1 11 Tf 40 740 Td 18 TL "
    for line in TEACHING_TEXT:
        text += f"({line}) Tj T* "
    stream.set_data((text + "ET").encode())
    page[NameObject("/Contents")] = writer._add_object(stream)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA", tmp_path)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with TestClient(main.app) as c:
        yield c


def course(client, cid="AI101"):
    r = client.post(
        "/api/courses",
        json={
            "id": cid,
            "name": "Introduction to AI",
            "description": "Build a thoughtful foundation.",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def source(client, cid="AI101"):
    r = client.post(
        f"/api/courses/{cid}/sources",
        files={"file": ("AI foundations.pdf", teaching_pdf(), "application/pdf")},
    )
    assert r.status_code == 201, r.text
    return r.json()


def asset(client, kind="quiz"):
    course(client)
    s = source(client)
    r = client.post(
        "/api/courses/AI101/components",
        json={
            "kind": kind,
            "title": "AI foundations",
            "source_ids": [s["id"]],
            "count": 3,
            "mode": "demo",
        },
    )
    assert r.status_code == 202, r.text
    a = client.get("/api/components/" + r.json()["id"]).json()
    assert a["status"] == "pending_review", a
    return a


def test_course_must_exist_and_ids_unique(client):
    assert (
        client.post(
            "/api/courses/UNKNOWN/sources", files={"file": ("a.pdf", teaching_pdf())}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/courses/UNKNOWN/components",
            json={"kind": "quiz", "title": "Test", "source_ids": ["none"]},
        ).status_code
        == 404
    )
    assert course(client, "ai101")["id"] == "AI101"
    assert (
        client.post(
            "/api/courses", json={"id": "AI101", "name": "Duplicate"}
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/api/courses", json={"id": "../bad", "name": "Bad path"}
        ).status_code
        == 422
    )


def test_upload_validation_and_course_scoping(client):
    course(client)
    s = source(client)
    course(client, "AI102")
    assert (
        client.post(
            "/api/courses/AI101/sources", files={"file": ("a.pdf", b"not a PDF")}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/courses/AI102/components",
            json={"kind": "quiz", "title": "Other course", "source_ids": [s["id"]]},
        ).status_code
        == 422
    )
    blank = PdfWriter()
    blank.add_blank_page(width=100, height=100)
    b = io.BytesIO()
    blank.write(b)
    assert (
        client.post(
            "/api/courses/AI101/sources", files={"file": ("scan.pdf", b.getvalue())}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/courses/AI101/components",
            json={
                "kind": "quiz",
                "title": "Missing key",
                "source_ids": [s["id"]],
                "mode": "gemini",
            },
        ).status_code
        == 422
    )


def test_review_publish_student_grade_and_edit_invalidation(client):
    a = asset(client)
    aid = a["id"]
    assert client.get("/api/student/courses/AI101").json()["components"] == []
    assert (
        client.post(
            f"/api/student/components/{aid}/attempt",
            json={"answers": [0, 1, 2], "version": 1},
        ).status_code
        == 404
    )
    assert (
        client.post(f"/api/components/{aid}/approve", json={"version": 1}).status_code
        == 200
    )
    q = client.get("/api/student/courses/AI101").json()["components"][0]["payload"][
        "questions"
    ][0]
    assert "correct_option_index" not in q and "explanation" not in q
    answers = [q["correct_option_index"] for q in a["payload"]["questions"]]
    assert (
        client.post(
            f"/api/student/components/{aid}/attempt",
            json={"answers": answers, "version": 1},
        ).json()["score"]
        == 3
    )
    assert (
        client.post(
            f"/api/student/components/{aid}/attempt",
            json={"answers": [-1, 0, 0], "version": 1},
        ).status_code
        == 422
    )
    changed = client.put(
        f"/api/components/{aid}",
        json={"title": "Updated quiz", "payload": a["payload"], "version": 1},
    ).json()
    assert changed["version"] == 2 and changed["status"] == "pending_review"
    assert client.get("/api/student/courses/AI101").json()["components"] == []
    assert (
        client.post(f"/api/components/{aid}/approve", json={"version": 1}).status_code
        == 409
    )
    assert (
        client.put(
            f"/api/components/{aid}",
            json={"title": "Stale edit", "payload": a["payload"], "version": 1},
        ).status_code
        == 409
    )


def test_video_requires_render_of_current_version(client, monkeypatch):
    a = asset(client, "video")
    aid = a["id"]
    assert (
        client.post(f"/api/components/{aid}/approve", json={"version": 1}).status_code
        == 409
    )
    preview = client.get(f"/api/components/{aid}/slides/0")
    assert preview.status_code == 200 and preview.content.startswith(b"\x89PNG")
    assert client.get(f"/api/components/{aid}/slides/-1").status_code == 404

    def fake_render(slides, name, folder, progress):
        folder.mkdir(parents=True)
        p = folder / "overview.mp4"
        p.write_bytes(b"test fixture")
        return p

    monkeypatch.setattr(main, "render", fake_render)
    monkeypatch.setattr(main, "available_voice", lambda: True)
    assert (
        client.post(f"/api/components/{aid}/render", json={"version": 1}).status_code
        == 202
    )
    assert client.get(f"/api/student/components/{aid}/video").status_code == 404
    assert (
        client.post(f"/api/components/{aid}/approve", json={"version": 1}).status_code
        == 200
    )
    assert client.get(f"/api/student/components/{aid}/video").status_code == 200
    edited = client.put(
        f"/api/components/{aid}",
        json={"title": "New video", "payload": a["payload"], "version": 1},
    ).json()
    assert not edited["has_video"] and edited["rendered_version"] is None
    assert client.get(f"/api/components/{aid}/video").status_code == 404
    assert client.get(f"/api/student/components/{aid}/video").status_code == 404
    assert (
        client.post(f"/api/components/{aid}/approve", json={"version": 2}).status_code
        == 409
    )


def test_invalid_quiz_cannot_be_saved(client):
    a = asset(client)
    a["payload"]["questions"][0]["options"] = ["same"] * 4
    assert (
        client.put(
            "/api/components/" + a["id"],
            json={"title": a["title"], "payload": a["payload"], "version": 1},
        ).status_code
        == 422
    )


def test_failed_job_is_visible_and_restart_marks_interrupted_jobs(client, monkeypatch):
    course(client)
    s = source(client)

    def broken(*args):
        raise ValueError("Generation could not complete.")

    monkeypatch.setattr(main, "generate", broken)
    a = client.post(
        "/api/courses/AI101/components",
        json={"kind": "quiz", "title": "Failure test", "source_ids": [s["id"]]},
    ).json()
    record = client.get("/api/components/" + a["id"]).json()
    assert (
        record["status"] == "failed"
        and record["error"] == "Generation could not complete."
    )
    with db.connect() as conn:
        conn.execute("UPDATE components SET status='rendering' WHERE id=?", (a["id"],))
    db.init()
    assert client.get("/api/components/" + a["id"]).json()["status"] == "failed"


def test_gemini_model_fallback_order_is_configurable(monkeypatch):
    monkeypatch.setenv("GEMINI_MODEL", "primary-model")
    monkeypatch.setenv(
        "GEMINI_FALLBACK_MODELS", "fallback-one, primary-model, fallback-two"
    )
    assert generation.configured_models() == [
        "primary-model",
        "fallback-one",
        "fallback-two",
    ]
