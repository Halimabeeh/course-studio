import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
DATA = Path(
    os.getenv("COURSE_STUDIO_DATA", str(Path(__file__).resolve().parents[1] / "data"))
)


def init():
    DATA.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS courses (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));
        CREATE TABLE IF NOT EXISTS sources (
          id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id),
          filename TEXT NOT NULL, pages INTEGER NOT NULL, characters INTEGER NOT NULL,
          content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));
        CREATE TABLE IF NOT EXISTS components (
          id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id), title TEXT NOT NULL,
          kind TEXT NOT NULL, status TEXT NOT NULL, mode TEXT NOT NULL, source_ids TEXT NOT NULL,
          payload TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 1,
          rendered_version INTEGER, video_path TEXT, error TEXT, progress TEXT,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));
        """)
        # A local single-process worker cannot resume a job interrupted by a restart.
        db.execute(
            "UPDATE components SET status='failed', error='The server restarted before this job finished. Retry the job.', progress=NULL WHERE status IN ('generating','rendering')"
        )


@contextmanager
def connect():
    db = sqlite3.connect(DATA / "studio.db", timeout=20)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def component(row):
    d = dict(row)
    for key in ("source_ids", "payload"):
        d[key] = json.loads(d[key])
    d["has_video"] = bool(d.pop("video_path"))
    return d
