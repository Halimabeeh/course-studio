import io
import json
import logging
import os
import sqlite3
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, BackgroundTasks, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import ValidationError
from pypdf import PdfReader
from . import db
from .models import CourseCreate, Generate, ComponentEdit, Quiz, Video, Version, Attempt
from .generation import generate, context_for
from .rendering import render, draw_slide, available_voice

log = logging.getLogger(__name__)
MAX_UPLOAD = 8 * 1024 * 1024


@asynccontextmanager
async def lifespan(app):
    db.init()
    yield


app = FastAPI(
    title="Course Studio",
    version="0.1.0",
    lifespan=lifespan,
    description="Local single-instructor prototype. Student endpoints enforce approval, but this is not an authentication boundary. Integrate your platform auth before deploying.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Content-Type"],
)


def course_or_404(conn, cid):
    row = conn.execute("SELECT * FROM courses WHERE id=?", (cid,)).fetchone()
    if not row:
        raise HTTPException(404, "Course not found")
    return dict(row)


def asset_or_404(conn, aid):
    row = conn.execute("SELECT * FROM components WHERE id=?", (aid,)).fetchone()
    if not row:
        raise HTTPException(404, "Component not found")
    return dict(row)


def check_edit(row, version):
    if row["status"] in ("generating", "rendering"):
        raise HTTPException(409, "Wait for the current job to finish.")
    if row["version"] != version:
        raise HTTPException(
            409, "This component changed in another window. Reload before editing."
        )


def fail(aid, error):
    log.exception("Component job failed: %s", aid)
    message = (
        str(error)
        if isinstance(error, ValueError) and not isinstance(error, ValidationError)
        else "The generation or rendering service could not finish. Check your connection, provider settings, and local voice, then retry. See backend logs for details."
    )
    with db.connect() as conn:
        conn.execute(
            "UPDATE components SET status='failed',error=?,progress=NULL WHERE id=?",
            (message[:700], aid),
        )


def generate_job(aid, request, sources):
    try:
        payload = generate(request.kind, request.count, sources, request.mode)
        with db.connect() as conn:
            conn.execute(
                "UPDATE components SET payload=?,status='pending_review',progress=NULL,error=NULL WHERE id=?",
                (json.dumps(payload), aid),
            )
    except Exception as e:
        fail(aid, e)


def render_job(aid, payload, version, course_name):
    try:

        def progress(message):
            with db.connect() as conn:
                conn.execute(
                    "UPDATE components SET progress=? WHERE id=?", (message, aid)
                )

        path = render(
            payload["slides"],
            course_name,
            db.DATA / "renders" / aid / str(version),
            progress,
        )
        with db.connect() as conn:
            conn.execute(
                "UPDATE components SET status='pending_review',video_path=?,rendered_version=?,error=NULL,progress=NULL WHERE id=? AND version=?",
                (str(path), version, aid, version),
            )
    except Exception as e:
        fail(aid, e)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY")),
        "local_voice_available": available_voice(),
        "mode": "local-prototype",
    }


@app.get("/api/courses")
def courses():
    with db.connect() as conn:
        return [dict(r) for r in conn.execute("""SELECT c.*,
        (SELECT count(*) FROM sources s WHERE s.course_id=c.id) AS source_count,
        (SELECT count(*) FROM components a WHERE a.course_id=c.id) AS component_count,
        (SELECT count(*) FROM components a WHERE a.course_id=c.id AND a.status='approved') AS approved_count
        FROM courses c ORDER BY c.created_at DESC, c.rowid DESC""")]


@app.post("/api/courses", status_code=201)
def create_course(body: CourseCreate):
    try:
        with db.connect() as conn:
            conn.execute(
                "INSERT INTO courses(id,name,description) VALUES(?,?,?)",
                (body.id, body.name, body.description),
            )
            return course_or_404(conn, body.id)
    except sqlite3.IntegrityError:
        raise HTTPException(
            409, "That course ID is already in use. Choose a unique ID."
        )


@app.get("/api/courses/{cid}")
def workspace(cid: str):
    with db.connect() as conn:
        course = course_or_404(conn, cid)
        course["sources"] = [
            dict(r)
            for r in conn.execute(
                "SELECT id,filename,pages,characters,created_at FROM sources WHERE course_id=? ORDER BY created_at",
                (cid,),
            )
        ]
        course["components"] = [
            db.component(r)
            for r in conn.execute(
                "SELECT * FROM components WHERE course_id=? ORDER BY created_at DESC, rowid DESC",
                (cid,),
            )
        ]
        return course


@app.post("/api/courses/{cid}/sources", status_code=201)
async def upload(cid: str, file: UploadFile = File(...)):
    with db.connect() as conn:
        course_or_404(conn, cid)
    content = await file.read(MAX_UPLOAD + 1)
    await file.close()
    if len(content) > MAX_UPLOAD:
        raise HTTPException(413, "PDFs must be smaller than 8 MB.")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose a valid PDF file.")
    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise ValueError(
                "Password-protected PDFs are not supported. Upload an unlocked copy."
            )
        if len(reader.pages) > 150:
            raise ValueError("Use a PDF with 150 pages or fewer.")
        pages = []
        for i, page in enumerate(reader.pages):
            text = " ".join((page.extract_text() or "").split())
            pages.append(f"[Page {i+1}]\n{text}")
        extracted = "\n".join(pages)
        if sum(len(x.split("\n", 1)[-1]) for x in pages) < 80:
            raise ValueError(
                "No usable text was found. Scanned PDFs need OCR first; please upload a text-based PDF."
            )
        if len(extracted) > 80_000:
            raise ValueError(
                "This PDF is too long for the prototype. Upload an extract under 80,000 characters."
            )
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception:
        raise HTTPException(422, "This PDF could not be read. Try exporting it again.")
    sid = uuid.uuid4().hex
    filename = Path((file.filename or "material.pdf").replace("\\", "/")).name[:180]
    with db.connect() as conn:
        conn.execute(
            "INSERT INTO sources(id,course_id,filename,pages,characters,content) VALUES(?,?,?,?,?,?)",
            (sid, cid, filename, len(pages), len(extracted), extracted),
        )
    return {
        "id": sid,
        "filename": filename,
        "pages": len(pages),
        "characters": len(extracted),
    }


@app.post("/api/courses/{cid}/components", status_code=202)
def create_component(cid: str, body: Generate, tasks: BackgroundTasks):
    with db.connect() as conn:
        course_or_404(conn, cid)
        sources = []
        for sid in dict.fromkeys(body.source_ids):
            row = conn.execute(
                "SELECT * FROM sources WHERE id=? AND course_id=?", (sid, cid)
            ).fetchone()
            if not row:
                raise HTTPException(422, "Select materials belonging to this course.")
            sources.append(dict(row))
        try:
            context_for(sources)
        except ValueError as e:
            raise HTTPException(422, str(e))
        if body.mode == "gemini" and not os.getenv("GEMINI_API_KEY"):
            raise HTTPException(
                422, "Connect Gemini in backend/.env first, or select Demo mode."
            )
        aid = uuid.uuid4().hex
        conn.execute(
            "INSERT INTO components(id,course_id,title,kind,status,mode,source_ids,progress) VALUES(?,?,?,?,'generating',?,?,?)",
            (
                aid,
                cid,
                body.title,
                body.kind,
                body.mode,
                json.dumps(body.source_ids),
                "Preparing your draft…",
            ),
        )
        result = db.component(asset_or_404(conn, aid))
    tasks.add_task(generate_job, aid, body, sources)
    return result


@app.get("/api/components/{aid}")
def get_component(aid: str):
    with db.connect() as conn:
        return db.component(asset_or_404(conn, aid))


@app.put("/api/components/{aid}")
def edit_component(aid: str, body: ComponentEdit):
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = asset_or_404(conn, aid)
        check_edit(row, body.version)
        try:
            payload = (
                (Quiz if row["kind"] == "quiz" else Video)
                .model_validate(body.payload)
                .model_dump()
            )
        except ValidationError:
            raise HTTPException(
                422,
                "Check every field: use four different quiz choices, or slides with a title, 1–3 points, narration and a source reference. Fields must stay within their length limits.",
            )
        conn.execute(
            "UPDATE components SET title=?,payload=?,version=version+1,status='pending_review',video_path=NULL,rendered_version=NULL,error=NULL WHERE id=?",
            (body.title, json.dumps(payload), aid),
        )
        return db.component(asset_or_404(conn, aid))


@app.post("/api/components/{aid}/render", status_code=202)
def render_component(aid: str, body: Version, tasks: BackgroundTasks):
    if not available_voice():
        raise HTTPException(
            422,
            "No local voice found. Install espeak-ng or use the built-in macOS voice.",
        )
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = asset_or_404(conn, aid)
        check_edit(row, body.version)
        if row["kind"] != "video":
            raise HTTPException(422, "Only videos can be rendered.")
        try:
            payload = Video.model_validate_json(row["payload"]).model_dump()
        except ValidationError:
            raise HTTPException(422, "Generate a valid script before rendering.")
        course = course_or_404(conn, row["course_id"])
        conn.execute(
            "UPDATE components SET status='rendering',error=NULL,progress='Starting narration…',video_path=NULL,rendered_version=NULL WHERE id=?",
            (aid,),
        )
        result = db.component(asset_or_404(conn, aid))
    tasks.add_task(render_job, aid, payload, row["version"], course["name"])
    return result


@app.post("/api/components/{aid}/approve")
def approve(aid: str, body: Version):
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = asset_or_404(conn, aid)
        check_edit(row, body.version)
        if row["status"] != "pending_review":
            raise HTTPException(409, "Only a completed draft can be approved.")
        if row["kind"] == "video" and (
            not row["video_path"] or row["rendered_version"] != row["version"]
        ):
            raise HTTPException(
                409, "Render and preview the current video before approving it."
            )
        conn.execute("UPDATE components SET status='approved' WHERE id=?", (aid,))
        return db.component(asset_or_404(conn, aid))


@app.post("/api/components/{aid}/unpublish")
def unpublish(aid: str, body: Version):
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = asset_or_404(conn, aid)
        check_edit(row, body.version)
        conn.execute(
            "UPDATE components SET status='pending_review' WHERE id=? AND status='approved'",
            (aid,),
        )
        return db.component(asset_or_404(conn, aid))


@app.get("/api/components/{aid}/slides/{index}")
def slide_preview(aid: str, index: int):
    with db.connect() as conn:
        row = asset_or_404(conn, aid)
        course = course_or_404(conn, row["course_id"])
    slides = json.loads(row["payload"]).get("slides", [])
    if index < 0 or index >= len(slides):
        raise HTTPException(404, "Slide not found")
    buffer = io.BytesIO()
    draw_slide(slides[index], index, len(slides), course["name"], buffer)
    return Response(
        buffer.getvalue(), media_type="image/png", headers={"Cache-Control": "no-store"}
    )


def video_response(aid, student=False):
    with db.connect() as conn:
        row = asset_or_404(conn, aid)
    if student and row["status"] != "approved":
        raise HTTPException(404, "Video not available")
    path = row["video_path"]
    if (
        not path
        or not Path(path).is_file()
        or row["rendered_version"] != row["version"]
    ):
        raise HTTPException(404, "Render the current video first.")
    return FileResponse(
        path,
        media_type="video/mp4",
        filename=f"{row['course_id']}-overview.mp4",
        content_disposition_type="inline",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/api/components/{aid}/video")
def instructor_video(aid: str):
    return video_response(aid)


@app.get("/api/student/courses/{cid}")
def student_course(cid: str):
    with db.connect() as conn:
        course = course_or_404(conn, cid)
        rows = conn.execute(
            "SELECT * FROM components WHERE course_id=? AND status='approved' ORDER BY created_at",
            (cid,),
        ).fetchall()
        assets = []
        for r in rows:
            item = db.component(r)
            if item["kind"] == "quiz":
                item["payload"] = {
                    "questions": [
                        {"question": q["question"], "options": q["options"]}
                        for q in item["payload"]["questions"]
                    ]
                }
            else:
                item["payload"] = {}
            assets.append(item)
        return {**course, "components": assets}


@app.get("/api/student/components/{aid}/video")
def student_video(aid: str):
    return video_response(aid, True)


@app.post("/api/student/components/{aid}/attempt")
def submit(aid: str, body: Attempt):
    with db.connect() as conn:
        row = asset_or_404(conn, aid)
    if row["status"] != "approved" or row["kind"] != "quiz":
        raise HTTPException(404, "Quiz not available")
    if body.version != row["version"]:
        raise HTTPException(409, "This quiz has changed. Reload it before submitting.")
    questions = json.loads(row["payload"])["questions"]
    if len(body.answers) != len(questions) or any(a < 0 or a > 3 for a in body.answers):
        raise HTTPException(422, "Answer every question before submitting.")
    results = [
        {
            "correct": a == q["correct_option_index"],
            "correct_option_index": q["correct_option_index"],
            "explanation": q["explanation"],
            "source_ref": q["source_ref"],
        }
        for a, q in zip(body.answers, questions)
    ]
    return {
        "score": sum(r["correct"] for r in results),
        "total": len(results),
        "results": results,
    }
