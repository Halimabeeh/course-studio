"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  FileQuestion,
  FileText,
  Film,
  GraduationCap,
  Layers3,
  LayoutGrid,
  Leaf,
  LoaderCircle,
  Plus,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  api,
  send,
  type Asset,
  type Course,
  type Health,
} from "../components/types";
import { Badge, Busy, Modal } from "../components/ui";
import Editor from "../components/editor";
import Student from "../components/student";

export default function Home() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [course, setCourse] = useState<Course | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [newCourse, setNewCourse] = useState(false);
  const [generate, setGenerate] = useState<"quiz" | "video" | null>(null);
  const [student, setStudent] = useState(false);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [uploading, setUploading] = useState(false);
  const [help, setHelp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const notify = useCallback((s: string) => setToast(s), []);
  const refreshCourses = useCallback(async () => {
    setCourses(await api<Course[]>("/courses"));
  }, []);
  async function openCourse(id: string) {
    setLoading(true);
    try {
      const c = await api<Course>(`/courses/${id}`);
      setCourse(c);
      setAsset(null);
      setStudent(false);
      setTab("all");
      window.history.replaceState(
        null,
        "",
        `?course=${encodeURIComponent(id)}`,
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function refreshCourse() {
    if (course) {
      const c = await api<Course>(`/courses/${course.id}`);
      setCourse(c);
    }
    await refreshCourses();
  }
  const initialize = useCallback(async () => {
    setLoading(true);
    try {
      const [cs, h] = await Promise.all([
        api<Course[]>("/courses"),
        api<Health>("/health"),
      ]);
      setCourses(cs);
      setHealth(h);
      setOffline(false);
      const id = new URLSearchParams(window.location.search).get("course");
      if (id)
        setCourse(await api<Course>(`/courses/${encodeURIComponent(id)}`));
    } catch (e) {
      setOffline(true);
      notify((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify]);
  useEffect(() => {
    void initialize();
  }, [initialize]);
  const processing = course?.components?.some((a) =>
    ["generating", "rendering"].includes(a.status),
  );
  useEffect(() => {
    if (!processing || !course) return;
    let active = true;
    let pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const updated = await api<Course>(`/courses/${course.id}`);
        if (active) {
          setCourse(updated);
          setAsset((prev) => {
            const next = updated.components?.find((a) => a.id === prev?.id);
            return next && JSON.stringify(next) !== JSON.stringify(prev)
              ? next
              : prev;
          });
        }
      } catch {
        if (active)
          setToast("Connection interrupted. Retrying the job status…");
      } finally {
        pending = false;
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [processing, course?.id]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 9000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function upload(file: File) {
    if (!course) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      notify("Please choose a PDF file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      notify("Choose a PDF smaller than 8 MB.");
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      await api(`/courses/${course.id}/sources`, {
        method: "POST",
        body: data,
      });
      await refreshCourse();
      notify("Material uploaded. You can now create a quiz or video.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }
  function updated(a: Asset) {
    setAsset(a);
    setCourse((c) =>
      c
        ? {
            ...c,
            components: c.components?.map((x) => (x.id === a.id ? a : x)),
          }
        : c,
    );
    void refreshCourses();
  }
  function goHome() {
    if (
      asset &&
      !window.confirm("Return to courses? Save any editor changes first.")
    )
      return;
    setCourse(null);
    setAsset(null);
    setStudent(false);
    window.history.replaceState(null, "", "/");
    void refreshCourses();
  }
  const filtered = courses.filter((c) =>
    `${c.name} ${c.id}`.toLowerCase().includes(query.toLowerCase()),
  );
  const components = (course?.components || []).filter(
    (a) => tab === "all" || a.kind === tab,
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          onClick={goHome}
          className="brand"
          aria-label="Course Studio home"
        >
          <span className="brand-mark">
            <Layers3 size={23} />
          </span>
          <span>
            course<span className="brand-light">studio</span>
            <small>THE CREATOR WORKSPACE</small>
          </span>
        </button>
        <div className="workspace-label">WORKSPACE</div>
        <button
          className={`nav-item ${!student ? "active" : ""}`}
          onClick={goHome}
        >
          <LayoutGrid size={18} />
          My courses<span className="nav-count">{courses.length}</span>
        </button>
        <button
          className={`nav-item ${student ? "active" : ""}`}
          disabled={!course}
          onClick={() => {
            if (
              !asset ||
              window.confirm(
                "Open student preview? Save any editor changes first.",
              )
            ) {
              setAsset(null);
              setStudent(true);
            }
          }}
        >
          <GraduationCap size={19} />
          Student preview
        </button>
        <div className="sidebar-note">
          <div className="note-icon">
            <Leaf size={20} />
          </div>
          <h3>
            A little preparation.
            <br />A lot of possibility.
          </h3>
          <p>Turn what you know into something others can learn.</p>
          <div className="note-decoration">
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="sidebar-bottom">
          <button onClick={() => setHelp(true)} className="nav-item">
            <CircleHelp size={18} />
            Quick guide
          </button>
          <div className="profile">
            <div className="avatar">I</div>
            <div>
              <strong>Instructor workspace</strong>
              <small>Local prototype</small>
            </div>
            <span className="online-dot" />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button onClick={goHome}>Workspace</button>
            <ChevronRight size={14} />
            <span>
              {student ? "Student preview" : course ? course.id : "My courses"}
            </span>
          </div>
          <div className="topbar-right">
            <span className="local-pill">
              <span />
              Local workspace
            </span>
            <div className="avatar small">I</div>
          </div>
        </header>
        <main>
          {offline ? (
            <div className="empty-state panel">
              <Layers3 size={32} />
              <h1>Let’s connect your workspace.</h1>
              <p>
                The FastAPI backend isn’t responding. Start it on port 8000,
                then try again.
              </p>
              <button className="button primary" onClick={initialize}>
                Try connection again
              </button>
            </div>
          ) : loading ? (
            <div className="empty-state">
              <Busy text="Opening your workspace…" />
            </div>
          ) : student && course ? (
            <Student cid={course.id} back={() => setStudent(false)} />
          ) : asset ? (
            <Editor
              key={asset.id}
              asset={asset}
              back={() => {
                setAsset(null);
                void refreshCourse();
              }}
              updated={updated}
              notify={notify}
            />
          ) : course ? (
            <div className="animate-in">
              <button className="back-link mb-5" onClick={goHome}>
                <ArrowLeft size={16} />
                All courses
              </button>
              <div className="course-heading">
                <div>
                  <div className="eyebrow mb-3">
                    COURSE WORKSPACE{" "}
                    <span className="course-code ml-2">{course.id}</span>
                  </div>
                  <h1 className="page-title">{course.name}</h1>
                  <p className="muted mt-3 max-w-2xl">
                    {course.description ||
                      "A space for your materials, ideas, and next great lesson."}
                  </p>
                </div>
                <button
                  className="button secondary"
                  onClick={() => setStudent(true)}
                >
                  <GraduationCap size={17} />
                  Student preview
                </button>
              </div>
              <div className="workspace-grid mt-8">
                <section className="materials panel">
                  <div className="flex justify-between items-center mb-2">
                    <h2 className="section-title">Source materials</h2>
                    <span className="count-pill">
                      {course.sources?.length || 0}
                    </span>
                  </div>
                  <p className="muted text-sm mb-5">
                    The starting point for every lesson.
                  </p>
                  <input
                    ref={input}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    aria-label="Upload course PDF"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                    }}
                  />
                  <button
                    className="upload-zone"
                    disabled={uploading}
                    onClick={() => input.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!uploading && e.dataTransfer.files[0])
                        void upload(e.dataTransfer.files[0]);
                    }}
                  >
                    {uploading ? (
                      <LoaderCircle className="animate-spin" size={26} />
                    ) : (
                      <UploadCloud size={27} />
                    )}
                    <strong>
                      {uploading
                        ? "Reading your PDF…"
                        : "Upload course material"}
                    </strong>
                    <span>Drop a PDF here or click to browse</span>
                    <small>Text-based PDF · Up to 8 MB</small>
                  </button>
                  <div className="space-y-3 mt-5">
                    {course.sources?.map((s) => (
                      <div className="source-row" key={s.id}>
                        <span className="file-icon">
                          <FileText size={20} />
                        </span>
                        <div className="min-w-0">
                          <strong title={s.filename}>{s.filename}</strong>
                          <small>
                            {s.pages} {s.pages === 1 ? "page" : "pages"} ·{" "}
                            {s.characters.toLocaleString()} characters
                          </small>
                        </div>
                        <Check
                          size={15}
                          className="text-emerald-700 shrink-0"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="material-tip">
                    <Sparkles size={16} />
                    <p>
                      Quizzes and video scripts use the materials you choose.
                      You always have the final say.
                    </p>
                  </div>
                </section>
                <section className="min-w-0">
                  <div className="creation-panel">
                    <div>
                      <span className="eyebrow">FROM MATERIAL TO MOMENT</span>
                      <h2>What will you create?</h2>
                      <p>
                        Start a draft. Add your expertise. Make it ready to
                        learn.
                      </p>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3 mt-5">
                      <button
                        disabled={!course.sources?.length}
                        className="create-option"
                        onClick={() => setGenerate("video")}
                      >
                        <span className="asset-icon video">
                          <Film size={21} />
                        </span>
                        <div>
                          <strong>Create a video</strong>
                          <small>Slides with spoken narration</small>
                        </div>
                        <Plus size={18} />
                      </button>
                      <button
                        disabled={!course.sources?.length}
                        className="create-option"
                        onClick={() => setGenerate("quiz")}
                      >
                        <span className="asset-icon quiz">
                          <FileQuestion size={21} />
                        </span>
                        <div>
                          <strong>Create a quiz</strong>
                          <small>Questions that build understanding</small>
                        </div>
                        <Plus size={18} />
                      </button>
                    </div>
                    {!course.sources?.length && (
                      <p className="text-xs mt-4">
                        Upload your first PDF to unlock creation.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-4 mt-8 mb-5">
                    <h2 className="section-title">
                      Course components{" "}
                      <span className="count-pill">
                        {course.components?.length || 0}
                      </span>
                    </h2>
                    <div className="tabs">
                      {[
                        ["all", "All"],
                        ["video", "Videos"],
                        ["quiz", "Quizzes"],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          className={tab === value ? "active" : ""}
                          onClick={() => setTab(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3">
                    {components.length ? (
                      components.map((a) => (
                        <div className="component-row panel" key={a.id}>
                          <span className={`asset-icon ${a.kind}`}>
                            {a.kind === "video" ? (
                              <Film size={22} />
                            ) : (
                              <FileQuestion size={22} />
                            )}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold break-words">
                                {a.title}
                              </h3>
                            </div>
                            <p className="muted text-xs mt-1">
                              {a.kind === "video"
                                ? "Video lesson"
                                : "Knowledge check"}{" "}
                              · {a.mode === "demo" ? "Demo draft" : "Gemini"}
                              {a.progress ? ` · ${a.progress}` : ""}
                            </p>
                            <div className="mt-2">
                              <Badge status={a.status} />
                            </div>
                            {a.error && (
                              <p className="text-xs danger mt-2">{a.error}</p>
                            )}
                          </div>
                          {["generating", "rendering"].includes(a.status) ? (
                            <LoaderCircle size={19} className="animate-spin" />
                          ) : a.status === "failed" &&
                            !a.payload.questions &&
                            !a.payload.slides ? (
                            <button
                              className="button secondary small-button"
                              onClick={() => setGenerate(a.kind)}
                            >
                              Create again
                            </button>
                          ) : (
                            <button
                              className="icon-button"
                              aria-label={`Open ${a.title}`}
                              onClick={() => setAsset(a)}
                            >
                              <ArrowRight size={19} />
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="empty-state panel compact">
                        <Layers3 size={28} />
                        <h3>
                          {tab === "all"
                            ? "Your next lesson starts here."
                            : `No ${tab === "video" ? "videos" : "quizzes"} yet.`}
                        </h3>
                        <p>
                          Create a component above. Your drafts will live here.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <div className="animate-in">
              <div className="dashboard-heading">
                <div>
                  <div className="eyebrow mb-3">
                    A SPACE TO CREATE, A PLACE TO LEARN
                  </div>
                  <h1 className="page-title">
                    Good ideas become
                    <br />
                    <span className="serif-emphasis">great courses.</span>
                  </h1>
                  <p className="muted mt-4 max-w-lg">
                    Bring your teaching materials. We’ll help you turn them into
                    <br className="hidden lg:block" /> thoughtful video lessons
                    and quizzes.
                  </p>
                </div>
                <button
                  className="button primary"
                  onClick={() => setNewCourse(true)}
                >
                  <Plus size={18} />
                  Create course
                </button>
              </div>
              <div className="journey-panel">
                <div className="journey-intro">
                  <span className="tiny-label">YOUR CREATIVE PROCESS</span>
                  <h2>From source to student.</h2>
                </div>
                <div className="journey-step">
                  <span>01</span>
                  <div>
                    <strong>Create a course</strong>
                    <small>Give your ideas a home</small>
                  </div>
                </div>
                <ChevronRight className="journey-arrow" size={18} />
                <div className="journey-step">
                  <span>02</span>
                  <div>
                    <strong>Add & create</strong>
                    <small>Turn PDFs into lessons</small>
                  </div>
                </div>
                <ChevronRight className="journey-arrow" size={18} />
                <div className="journey-step">
                  <span>03</span>
                  <div>
                    <strong>Review & share</strong>
                    <small>Your expertise, your approval</small>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                <h2 className="section-title">
                  My courses{" "}
                  <span className="count-pill">{courses.length}</span>
                </h2>
                <div className="search-field">
                  <Search size={16} />
                  <input
                    aria-label="Search courses"
                    placeholder="Find a course…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="course-grid">
                {filtered.map((c, i) => (
                  <button
                    key={c.id}
                    onClick={() => openCourse(c.id)}
                    className="course-card panel text-left"
                  >
                    <div className={`course-cover tone-${i % 3}`}>
                      <div className="cover-grid" />
                      <span className="cover-code">{c.id}</span>
                      <div className="book-art">
                        <div />
                        <BookOpen size={56} strokeWidth={1.1} />
                        <span />
                        <span />
                      </div>
                      <div className="cover-label">A NEW WAY TO LEARN</div>
                    </div>
                    <div className="p-6">
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-xs muted">
                          {c.source_count || 0} source{" "}
                          {(c.source_count || 0) === 1 ? "file" : "files"}
                        </span>
                        <span className="course-state">
                          {c.approved_count
                            ? `${c.approved_count} approved`
                            : "In progress"}
                        </span>
                      </div>
                      <h3 className="text-xl font-semibold leading-snug">
                        {c.name}
                      </h3>
                      <p className="muted text-sm mt-2 line-clamp-2 min-h-10">
                        {c.description ||
                          "Your materials, lessons, and knowledge checks in one place."}
                      </p>
                      <div className="course-card-footer">
                        <span>
                          <Film size={14} />
                          {c.component_count || 0} components
                        </span>
                        <ArrowRight size={18} />
                      </div>
                    </div>
                  </button>
                ))}
                {!query && (
                  <button
                    className="new-course-card"
                    onClick={() => setNewCourse(true)}
                  >
                    <span className="plus-circle">
                      <Plus size={26} />
                    </span>
                    <h3>
                      Create your {courses.length ? "next" : "first"} course
                    </h3>
                    <p>
                      A name, a course ID,
                      <br />
                      and a world of possibilities.
                    </p>
                    <span className="text-button mt-4">
                      Let’s get started
                      <ArrowRight size={16} />
                    </span>
                  </button>
                )}
              </div>
              {query && !filtered.length && (
                <div className="empty-state panel">
                  <Search size={25} />
                  <h3>No matching courses</h3>
                  <p>Try a different name or course ID.</p>
                </div>
              )}
              <div className="dashboard-footer">
                <Leaf size={16} />
                <span>
                  Built for thoughtful teaching. Everything starts with a
                  course.
                </span>
              </div>
            </div>
          )}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {newCourse && (
        <CreateCourse
          close={() => setNewCourse(false)}
          created={async (c) => {
            setNewCourse(false);
            await refreshCourses();
            await openCourse(c.id);
            notify("Your course is ready. Add a PDF to start creating.");
          }}
        />
      )}
      {generate && course && (
        <GenerateForm
          kind={generate}
          course={course}
          health={health}
          close={() => setGenerate(null)}
          created={async () => {
            setGenerate(null);
            await refreshCourse();
            notify(
              "Your draft is being prepared. You can keep working while it runs.",
            );
          }}
        />
      )}
      {help && (
        <Modal
          title="A simple path to your first lesson"
          close={() => setHelp(false)}
        >
          <ol className="guide-list">
            <li>
              <strong>Create a course.</strong> Add a name and unique course ID.
            </li>
            <li>
              <strong>Upload a PDF.</strong> Use selectable text, up to 8 MB and
              80,000 characters.
            </li>
            <li>
              <strong>Create a quiz or video.</strong> Choose source files and
              Demo or Gemini mode.
            </li>
            <li>
              <strong>Make it yours.</strong> Edit answers, slide points, and
              narration. Render videos after editing.
            </li>
            <li>
              <strong>Approve and preview.</strong> Open Student preview to
              watch lessons or answer quizzes.
            </li>
          </ol>
          <div className="notice mt-5">
            Demo works without an API key. Gemini requires your key in
            backend/.env. This local prototype has no login system.
          </div>
        </Modal>
      )}
    </div>
  );
}

function CreateCourse({
  close,
  created,
}: {
  close: () => void;
  created: (c: Course) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal
      title="Give your course a home."
      close={() => {
        if (!busy) close();
      }}
    >
      <p className="muted -mt-2 mb-6">
        Start with the essentials. Add your lessons next.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            const c = await api<Course>(
              "/courses",
              send({
                name: data.get("name"),
                id: data.get("id"),
                description: data.get("description"),
              }),
            );
            await created(c);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <div className="space-y-5">
          <label>
            Course name
            <input
              autoFocus
              name="name"
              placeholder="e.g. Introduction to Artificial Intelligence"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label>
            Course ID
            <input
              name="id"
              placeholder="e.g. AI101"
              required
              minLength={2}
              maxLength={32}
              pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,31}"
            />
            <span className="text-xs muted font-normal">
              A unique ID using letters, numbers, hyphens or underscores.
            </span>
          </label>
          <label>
            Description <span className="muted font-normal">(optional)</span>
            <textarea
              name="description"
              rows={3}
              maxLength={500}
              placeholder="What will your students discover?"
            />
          </label>
        </div>
        {error && (
          <div className="error mt-5" role="alert">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 mt-7">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? (
              <Busy text="Creating…" />
            ) : (
              <>
                <Plus size={17} />
                Create course
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function GenerateForm({
  kind,
  course,
  health,
  close,
  created,
}: {
  kind: "quiz" | "video";
  course: Course;
  health: Health | null;
  close: () => void;
  created: () => Promise<void>;
}) {
  const [mode, setMode] = useState(
    health?.gemini_configured ? "gemini" : "demo",
  );
  const [sources, setSources] = useState(
    course.sources?.map((s) => s.id) || [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal
      title={
        kind === "quiz"
          ? "Create a knowledge check."
          : "Let’s build a video lesson."
      }
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            await api(
              `/courses/${course.id}/components`,
              send({
                kind,
                title: data.get("title"),
                count: Number(data.get("count")),
                source_ids: sources,
                mode,
              }),
            );
            await created();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <label>
          Component title
          <input
            name="title"
            required
            minLength={2}
            maxLength={100}
            defaultValue={
              kind === "quiz"
                ? `${course.name.slice(0, 65)} — Quiz`
                : `${course.name.slice(0, 65)} — Overview`
            }
            autoFocus
          />
        </label>
        <div className="grid grid-cols-2 gap-4 mt-5">
          <label>
            {kind === "quiz" ? "Questions" : "Slides"}
            <select name="count" defaultValue="5">
              {[3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Generation mode
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="demo">Demo · no API key</option>
              <option value="gemini" disabled={!health?.gemini_configured}>
                Gemini{" "}
                {health?.gemini_configured ? "· connected" : "· not connected"}
              </option>
            </select>
          </label>
        </div>
        <p className="text-xs muted mt-3">
          {mode === "demo"
            ? "Demo uses source extracts and simple templates. It is for testing the workflow, not a substitute for AI generation."
            : "Selected PDF text will be sent to Gemini to create this draft."}
        </p>
        <fieldset className="mt-6">
          <legend className="field-label mb-3">Use these materials</legend>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {course.sources?.map((s) => (
              <label key={s.id} className="source-choice">
                <input
                  type="checkbox"
                  checked={sources.includes(s.id)}
                  onChange={(e) =>
                    setSources(
                      e.target.checked
                        ? [...sources, s.id]
                        : sources.filter((x) => x !== s.id),
                    )
                  }
                />
                <FileText size={17} />
                <span className="break-all">{s.filename}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {kind === "video" && (
          <div className="notice mt-5">
            We’ll prepare an editable storyboard first. After reviewing it,
            render the slides and narration into a video.
          </div>
        )}
        {error && (
          <div className="error mt-5" role="alert">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 mt-7">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="button primary" disabled={busy || !sources.length}>
            {busy ? (
              <Busy />
            ) : (
              <>
                <Sparkles size={17} />
                Create draft
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
