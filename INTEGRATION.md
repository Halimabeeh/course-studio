# Integration into the existing learning platform

The prototype keeps the required stack: Next.js App Router and Tailwind on the frontend, FastAPI on the backend. The AI provider, rendering code, and persistence are separate modules.

## Replace the local context with your platform context

Use your existing course record and user session. Map its primary key to `course_id`, and retain a separate human-readable course code if your existing IDs are UUIDs. The prototype currently uses the user-entered code as the primary key and stores it uppercase; do not introduce a competing course identity in production.

Replace the raw SQLite access in `app/db.py` and route handlers with your existing ORM/database and migrations. The minimum entities are courses, source materials, and components. Each component owns a validated JSON payload, approval state, content version, rendered version, and optional video path.

## Enforce authorization

Add existing authentication dependencies to every instructor route. Verify ownership or editing permission against the route's course or the component's parent course. Student endpoints need login, enrollment, publication, and access checks. The local frontend's role switch must not be used as authorization.

Avoid passing local filesystem paths to clients. Video routes already return media without revealing the path. Replace those paths with private object-storage keys and issue short-lived signed media URLs only after authorization. Scope source download and preview endpoints similarly if added.

## Preserve review semantics

- New generated content starts in `pending_review`.
- Edits increment `version`, reset approval, and invalidate the video render.
- `rendered_version` must match the current content version before a video can be approved.
- Student list and media routes must require approval.
- Quiz answers and explanations are omitted from the initial student payload and returned by the grading endpoint after submission.
- Edit requests include a version number to reject stale overwrites.

When adding richer assessment policies, decide whether learners may retry, when answers are revealed, and how attempts and marks are stored. The prototype allows immediate feedback and repeated attempts.

## Replace local workers and storage

FastAPI `BackgroundTasks` are sufficient for this local prototype; production should use your existing durable worker system. Store job IDs, stage/progress, retries, and cancellation state. Use idempotent jobs and version checks before committing render results. Bound concurrent jobs per instructor and per worker.

Move rendered videos to your existing media store. Replace local computer narration with your chosen speech provider if needed. `rendering.render()` accepts validated slides and returns an MP4, so it can run in a worker without the frontend. Its current templates can later be extended with illustrations, narration controls, captions, and animation.

## Source and provider handling

Keep API keys server-side. Let your existing configuration/secret manager supply them. Gemini receives selected extracted text, with page labels; source text is explicitly treated as reference data rather than executable instructions. Structured schemas validate shape and lengths but cannot guarantee factual accuracy, so instructor review remains essential.

Add your platform's upload scanning, OCR, object storage, content retention, and larger-document retrieval/chunking policies before accepting broader files. The current extractor intentionally rejects oversized or scanned sources rather than hiding missing context.

## Frontend reuse

- `components/editor.tsx`: quiz and video editors.
- `components/student.tsx`: approved-content preview and quiz player.
- `components/types.ts`: API contracts and fetch wrapper.
- `app/page.tsx`: course list, upload panel, and creation forms; split into your existing routes as needed.

The prototype's CSS contains global selectors for inputs, labels, and buttons. Port these into your design system or scope them to the course-creator module to avoid affecting existing screens. The frontend currently uses Next.js 16, React 19, and Tailwind 4; align these with your platform's versions rather than upgrading the platform solely to match the prototype.

Before integrating, the useful inputs are your repository, course/user models, authentication dependencies, frontend routing and design conventions, current package versions, media storage, and background job infrastructure.
