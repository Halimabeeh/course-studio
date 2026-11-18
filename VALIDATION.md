# Validation record

Completed 22 October 2026 on macOS.

## Automated checks

- Next.js production build: passed, including TypeScript compilation.
- FastAPI workflow tests: 6 passed.
- Shell launcher syntax: passed. Live startup returned HTTP 200 from both FastAPI and Next.js; Ctrl+C shut down the test servers.
- Dependency installation: completed; the npm install reported no known vulnerabilities at installation time.

The backend tests cover course prerequisites and ID uniqueness, invalid or scanned PDFs, source ownership, missing provider credentials, approval filtering, withholding initial answer keys, grading, stale edits, invalid options, video render/version requirements, and interrupted job recovery.

Test output includes one non-failing upstream warning: Starlette currently deprecates its httpx-based test-client transport. The tests still pass with the pinned packages.

## Live service checks

- Existing environment-provided Gemini credentials successfully generated a three-question quiz.
- Gemini successfully generated a three-slide storyboard from a small synthetic teaching PDF.
- Demo mode generated extractive quiz and slide drafts without making AI requests.
- Local macOS speech and FFmpeg rendered both demo and Gemini-authored video content.
- The Gemini-authored video loaded in the student player with no media error: 1280×720, H.264/AAC, approximately 41.29 seconds.
- A frame extracted from a rendered MP4 was visually inspected for text placement and readability.

## Browser walkthrough

Verified through the interface:

1. Created START101 with a name and unique ID.
2. Confirmed component creation was disabled until a PDF was uploaded.
3. Uploaded the synthetic PDF and confirmed creation became available.
4. Generated a Gemini storyboard, edited its layout, saved, rendered, and approved it.
5. Opened the approved lesson in student preview and verified the video loaded.
6. Edited and approved the Gemini quiz, leaving unapproved drafts hidden from student preview.
7. Submitted answers and received the expected score, explanations, and source references.
8. Checked the layout at desktop and phone widths; no horizontal document overflow was detected at 1440 px or 390 px.

## Limits of verification

Tests use small text PDFs and a synthetic AI teaching sample. Large documents, other operating-system voices, OCR, production authentication, enrolled learner access, durable workers, cloud storage, and the main learning platform have not been integrated or tested. AI structure is validated, but factual correctness still requires instructor review.

`sample-overview.mp4` is the actual Gemini-authored narrated video from the walkthrough. The source ZIP excludes credentials, installed dependencies, build output, and the local database. The existing project folder retains sample courses and their local data.
