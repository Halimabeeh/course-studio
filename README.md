# Course Studio

A standalone prototype for your existing **Next.js + Tailwind + FastAPI** learning platform. Create a course first, upload PDFs inside it, then build and review quizzes and narrated slide videos. The original specification was used as a guide; this implementation was written for the simplified workflow.

## Open the prototype

From a terminal in this folder, run `./start.sh` to start both servers on macOS/Linux (dependencies are already installed on this computer). Keep the terminal open, then visit **http://127.0.0.1:3000**. Press Ctrl+C to stop. The launcher checks for occupied ports before starting.

Alternatively, use the two PyCharm terminals described below.

- `DEMO101` is a sample AI Foundations course with demonstration components.
- `START101` is a course created during the browser walkthrough. Its uploaded sample and video show the creation flow.
- Create a new course for your own work. IDs are unique and normalized to uppercase.

The source ZIP intentionally excludes local data and dependencies, so an extracted copy starts with an empty course list.

Your SQLite database, extracted source text, and rendered videos are stored under `backend/data/` and persist across restarts. That directory is excluded from Git. Original PDF files are read for extraction; the prototype retains their text and page references, not the original files.

## Run in PyCharm

1. Open the **course-studio** directory as a project.
2. Select `backend/.venv/bin/python` as the Python interpreter. On a different computer, create a virtual environment first (Python 3.11 or newer).
3. Open two terminal tabs in PyCharm and run the commands below.

Backend terminal, from the project root:

```sh
cd backend
# First-time setup on another machine:
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
# Run one worker. Do not enable auto-reload while rendering a video.
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend terminal, from the project root (Node.js 20.9+):

```sh
cd frontend
npm ci
npm run dev
```

For a PyCharm Python run configuration, select **Module name** `uvicorn`, parameters `app.main:app --host 127.0.0.1 --port 8000`, and set the working directory to `backend`. The frontend can run through its `dev` npm script or the terminal.

On Windows, activate the virtual environment using `.venv\Scripts\activate` and use `python` instead of `python3` if appropriate. macOS includes the local voice used here. Linux and Windows need **espeak-ng** on PATH for narration. FFmpeg is provided by `imageio-ffmpeg`; it does not need a separate system installation. Set `STUDIO_FONT` and `STUDIO_FONT_BOLD` to font file paths if your system lacks Arial or DejaVu Sans.

## Connect Gemini

The prototype was tested successfully with Gemini credentials already available in the development session. A separate PyCharm session may not inherit them.

Copy `backend/.env.example` to `backend/.env`, fill in `GEMINI_API_KEY`, and restart the backend. Keep the key in the backend only—never in a `NEXT_PUBLIC_` variable or source control. Do not paste your key into chat. `GEMINI_MODEL` is configurable; the tested default is `gemini-3.8-flash`.

```dotenv
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.8-flash
# Optional fallbacks for temporary Gemini demand or rate-limit errors.
GEMINI_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-2.5-flash
```

**Demo mode** needs no key. It extracts sentences and creates obvious template questions/slide content, labeled as demo throughout the interface. It tests the workflow; it does not silently pretend to be AI generation. **Gemini mode** sends only the selected course's extracted source text to Google's API and validates the returned structure before saving. Provider charges and quotas depend on your account.

If Gemini returns a temporary high-demand (`503`) or rate-limit (`429`) response, Course Studio automatically tries the models in `GEMINI_FALLBACK_MODELS`. The component will show a clear retry message only after all configured models fail. Authentication, billing, malformed-request, and safety errors are not retried with another model.

## Try the full workflow

1. Create a course with a name and unique ID.
2. Upload a text-based PDF: up to 8 MB, 150 pages, and 80,000 extracted characters. Scanned PDFs require OCR outside this prototype.
3. Choose **Create a quiz** or **Create a video**, select the source files, generation mode, and 3–8 questions/slides. The combined source context is limited to 80,000 characters; oversized selections are rejected rather than silently truncated.
4. Review and edit the draft. Quizzes support changing questions, four answer choices, the correct choice, explanations, and source references.
5. Videos support editable slide titles, 1–3 on-screen points, layout (title, points, steps, highlight), narration, and references. Review the script, then select **Render video**. A local voice and FFmpeg create a real 1280×720 H.264/AAC MP4 with basic fades.
6. Preview and approve the result. A video cannot be approved before its current version has rendered.
7. Open **Student preview**. It shows only approved components, plays videos, and grades quiz submissions without including answer keys in the initial student response.
8. Editing an approved component removes it from student preview. Editing a video also invalidates its previous render. Render and approve again to publish the new version. **Unpublish** hides a component without deleting it.

No virtual presenter, video subscription, or image-generation account is needed. The first renderer intentionally uses simple illustrated-style layouts and process boxes, not the full custom artwork and motion design in your reference video. Narration currently uses the computer's default voice.

## Project structure

```text
course-studio/
  backend/
    app/
      main.py          FastAPI routes and background job orchestration
      db.py            SQLite persistence and startup recovery
      models.py        Validated course, quiz, video, and edit schemas
      generation.py    Gemini adapter and clearly labeled demo generator
      rendering.py     Slide layouts, local narration, MP4 rendering
    tests/             Workflow and approval tests
    .env.example       Provider configuration template
    requirements.txt
    requirements-dev.txt
  frontend/
    app/               Next.js App Router, Tailwind styles, workspace
    components/        Editors, student preview, shared API types
  INTEGRATION.md       How to connect this to the main platform
```

API documentation is at **http://127.0.0.1:8000/docs**. Next.js proxies `/api/*` to FastAPI; set the frontend server environment variable `BACKEND_URL` to change the upstream address.

## Validation

```sh
cd backend
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

```sh
cd frontend
npm run typecheck
npm run build
```

The automated tests exercise course prerequisites and uniqueness, upload checks, cross-course source rejection, approval visibility, quiz scoring, stale edits, invalid answer options, render-version validation, and interrupted jobs. Browser testing and a real Gemini call / MP4 render supplement those tests. See `VALIDATION.md` for results.

## Prototype boundaries

This is a **local, single-instructor prototype**, with no login or enrollment checks. Student preview is a filtered view, not an authentication boundary; instructor routes are available to anyone who can reach this server. Keep it bound to loopback until your main platform's authentication and authorization are integrated.

Background tasks run in the single FastAPI process. Restarting it interrupts running jobs; the next startup marks them failed so the UI does not remain stuck. Generation failures can be recreated from the course workspace; failed renders can be retried in the editor. These jobs do not provide durable retries or distributed scheduling. Quiz attempts are graded but are not stored as learner records.

There is no OCR, multi-instructor access control, course deletion, source deletion, analytics, cloud storage, or production deployment in this version. Course name and ID are fixed after creation. These can be added against your main application's requirements.
