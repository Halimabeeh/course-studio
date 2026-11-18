"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Film,
  Plus,
  Save,
  Trash2,
  Undo2,
  Play,
  FileCheck2,
} from "lucide-react";
import { api, send, type Asset, type Question, type Slide } from "./types";
import { Badge, Busy } from "./ui";

export default function Editor({
  asset,
  back,
  updated,
  notify,
}: {
  asset: Asset;
  back: () => void;
  updated: (a: Asset) => void;
  notify: (s: string) => void;
}) {
  const [draft, setDraft] = useState<Asset>(structuredClone(asset));
  const [busy, setBusy] = useState("");
  const [slideIndex, setSlideIndex] = useState(0);
  const dirty =
    draft.title !== asset.title ||
    JSON.stringify(draft.payload) !== JSON.stringify(asset.payload);
  useEffect(() => {
    setDraft(structuredClone(asset));
  }, [asset]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const locked = !!busy || ["rendering", "generating"].includes(asset.status);
  async function save(): Promise<Asset> {
    if (!dirty) return asset;
    return api<Asset>(
      `/components/${asset.id}`,
      send(
        { title: draft.title, payload: draft.payload, version: asset.version },
        "PUT",
      ),
    );
  }
  async function action(name: string) {
    setBusy(name);
    try {
      let current = await save();
      if (current !== asset) updated(current);
      if (name !== "save")
        current = await api<Asset>(
          `/components/${asset.id}/${name}`,
          send({ version: current.version }),
        );
      updated(current);
      notify(
        name === "save"
          ? "Changes saved."
          : name === "render"
            ? "Video rendering started."
            : name === "approve"
              ? "Approved and available in student preview."
              : "Removed from student preview.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const questions = draft.payload.questions || [];
  const slides = draft.payload.slides || [];
  const currentSlide = slides[Math.min(slideIndex, slides.length - 1)];
  function questionEdit(i: number, patch: Partial<Question>) {
    setDraft({
      ...draft,
      payload: {
        questions: questions.map((q, j) => (i === j ? { ...q, ...patch } : q)),
      },
    });
  }
  function slideEdit(patch: Partial<Slide>) {
    setDraft({
      ...draft,
      payload: {
        slides: slides.map((s, i) =>
          i === slideIndex ? { ...s, ...patch } : s,
        ),
      },
    });
  }
  return (
    <div className="animate-in">
      <button
        className="back-link mb-5"
        onClick={() => {
          if (
            !dirty ||
            window.confirm(
              "Leave this editor and discard your unsaved changes?",
            )
          )
            back();
        }}
      >
        <ArrowLeft size={16} />
        Back to course
      </button>
      <div className="editor-header">
        <div>
          <div className="eyebrow mb-2">
            {asset.kind === "quiz" ? "QUIZ EDITOR" : "VIDEO WORKSHOP"}
          </div>
          <h1 className="page-title">Make it your own.</h1>
          <p className="muted mt-2">
            {asset.kind === "quiz"
              ? "Review each question, choose the right answer, and add your perspective."
              : "Shape the story, review the narration, then render your lesson."}
          </p>
        </div>
        <Badge status={asset.status} />
      </div>
      {asset.mode === "demo" && (
        <div className="notice mt-5">
          Demo draft · Extracted text and template content, not AI-written
          teaching material. Review and improve it before approval.
        </div>
      )}
      {asset.error && (
        <div className="error mt-5" role="alert">
          {asset.error}
        </div>
      )}
      {["rendering", "generating"].includes(asset.status) && (
        <div className="notice mt-5">
          <Busy text={asset.progress || "Preparing your component…"} />
        </div>
      )}
      <div className="panel p-5 mt-6 flex flex-wrap gap-4 items-end">
        <label className="flex-1 min-w-52">
          Component title
          <input
            maxLength={100}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            disabled={locked}
          />
        </label>
        <button
          className="button secondary"
          disabled={locked || !dirty}
          onClick={() => action("save")}
        >
          {busy === "save" ? (
            <Busy text="Saving" />
          ) : (
            <>
              <Save size={16} />
              Save changes
            </>
          )}
        </button>
      </div>
      <fieldset disabled={locked} className="contents">
        {asset.kind === "quiz" ? (
          <div className="space-y-5 mt-6">
            {questions.map((q, i) => (
              <section key={i} className="panel p-6">
                <div className="flex items-center justify-between mb-5">
                  <span className="eyebrow">
                    QUESTION {String(i + 1).padStart(2, "0")}
                  </span>
                  <button
                    className="icon-button"
                    aria-label={`Delete question ${i + 1}`}
                    disabled={questions.length <= 1}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        payload: {
                          questions: questions.filter((_, j) => j !== i),
                        },
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <label>
                  Question
                  <textarea
                    maxLength={500}
                    rows={2}
                    value={q.question}
                    onChange={(e) =>
                      questionEdit(i, { question: e.target.value })
                    }
                  />
                </label>
                <div className="grid md:grid-cols-2 gap-3 my-5">
                  {q.options.map((option, j) => (
                    <div
                      key={j}
                      className={`answer-edit ${q.correct_option_index === j ? "selected" : ""}`}
                    >
                      <input
                        aria-label={`Mark option ${j + 1} correct for question ${i + 1}`}
                        type="radio"
                        name={`correct-${i}`}
                        checked={q.correct_option_index === j}
                        onChange={() =>
                          questionEdit(i, { correct_option_index: j })
                        }
                      />
                      <span className="option-letter">{"ABCD"[j]}</span>
                      <input
                        aria-label={`Question ${i + 1}, option ${j + 1}`}
                        maxLength={500}
                        value={option}
                        onChange={(e) =>
                          questionEdit(i, {
                            options: q.options.map((o, k) =>
                              k === j ? e.target.value : o,
                            ),
                          })
                        }
                      />
                      {q.correct_option_index === j && <Check size={17} />}
                    </div>
                  ))}
                </div>
                <p className="text-xs muted mb-5">
                  Select the circle beside the correct answer.
                </p>
                <label>
                  Answer explanation
                  <textarea
                    maxLength={1000}
                    rows={2}
                    value={q.explanation}
                    onChange={(e) =>
                      questionEdit(i, { explanation: e.target.value })
                    }
                  />
                </label>
                <label className="mt-4">
                  Source reference
                  <input
                    maxLength={250}
                    value={q.source_ref}
                    onChange={(e) =>
                      questionEdit(i, { source_ref: e.target.value })
                    }
                  />
                </label>
              </section>
            ))}
            <button
              className="button secondary"
              disabled={questions.length >= 10}
              onClick={() =>
                setDraft({
                  ...draft,
                  payload: {
                    questions: [
                      ...questions,
                      {
                        question: "",
                        options: ["", "", "", ""],
                        correct_option_index: 0,
                        explanation: "",
                        source_ref: "",
                      },
                    ],
                  },
                })
              }
            >
              <Plus size={16} />
              Add question
            </button>
          </div>
        ) : (
          <div className="video-editor mt-6">
            <div className="panel p-4">
              <div className="eyebrow mb-4">
                STORYBOARD · {slides.length} SLIDES
              </div>
              <div className="slide-list">
                {slides.map((s, i) => (
                  <button
                    key={i}
                    className={`slide-tab ${slideIndex === i ? "active" : ""}`}
                    onClick={() => setSlideIndex(i)}
                  >
                    <span className="slide-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-left">
                      <strong>{s.title || "Untitled slide"}</strong>
                      <small>{s.layout}</small>
                    </span>
                  </button>
                ))}
              </div>
              <button
                className="button secondary mt-4 w-full"
                disabled={slides.length >= 8}
                onClick={() => {
                  setDraft({
                    ...draft,
                    payload: {
                      slides: [
                        ...slides,
                        {
                          title: "New slide",
                          layout: "bullets",
                          bullets: ["Your key point"],
                          narration: "Add your narration here.",
                          source_ref: "Instructor notes",
                        },
                      ],
                    },
                  });
                  setSlideIndex(slides.length);
                }}
              >
                <Plus size={15} />
                Add slide
              </button>
            </div>
            {currentSlide && (
              <div className="panel p-5 min-w-0">
                <div className={`slide-canvas ${currentSlide.layout}`}>
                  <div className="flex justify-between text-xs uppercase tracking-widest">
                    <span>Course Studio</span>
                    <span>
                      {slideIndex + 1} / {slides.length}
                    </span>
                  </div>
                  <h2>{currentSlide.title}</h2>
                  <div className="slide-points">
                    {currentSlide.bullets.map((b, i) => (
                      <div key={i}>
                        {currentSlide.layout === "steps" && (
                          <span className="step-index">{i + 1}</span>
                        )}
                        {b}
                      </div>
                    ))}
                  </div>
                  <div className="slide-source">{currentSlide.source_ref}</div>
                </div>
                <p className="text-xs muted mt-2 mb-6">
                  Layout preview · The exported video uses the same slide
                  structure.
                </p>
                <div className="grid sm:grid-cols-[1fr_150px] gap-4">
                  <label>
                    Slide title
                    <input
                      maxLength={90}
                      value={currentSlide.title}
                      onChange={(e) => slideEdit({ title: e.target.value })}
                    />
                  </label>
                  <label>
                    Layout
                    <select
                      value={currentSlide.layout}
                      onChange={(e) =>
                        slideEdit({ layout: e.target.value as Slide["layout"] })
                      }
                    >
                      <option value="title">Title card</option>
                      <option value="bullets">Key points</option>
                      <option value="steps">Process steps</option>
                      <option value="quote">Highlight</option>
                    </select>
                  </label>
                </div>
                <div className="mt-4">
                  <span className="field-label">
                    On-screen points{" "}
                    <span className="muted font-normal">(up to 3)</span>
                  </span>
                  {currentSlide.bullets.map((b, i) => (
                    <div key={i} className="flex gap-2 mt-2">
                      <input
                        aria-label={`Slide point ${i + 1}`}
                        maxLength={160}
                        value={b}
                        onChange={(e) =>
                          slideEdit({
                            bullets: currentSlide.bullets.map((p, j) =>
                              j === i ? e.target.value : p,
                            ),
                          })
                        }
                      />
                      <button
                        className="icon-button"
                        aria-label={`Remove point ${i + 1}`}
                        disabled={currentSlide.bullets.length <= 1}
                        onClick={() =>
                          slideEdit({
                            bullets: currentSlide.bullets.filter(
                              (_, j) => j !== i,
                            ),
                          })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                  {currentSlide.bullets.length < 3 && (
                    <button
                      className="text-button mt-2"
                      onClick={() =>
                        slideEdit({ bullets: [...currentSlide.bullets, ""] })
                      }
                    >
                      <Plus size={14} />
                      Add point
                    </button>
                  )}
                </div>
                <label className="mt-5">
                  Narration
                  <textarea
                    maxLength={900}
                    rows={4}
                    value={currentSlide.narration}
                    onChange={(e) => slideEdit({ narration: e.target.value })}
                  />
                  <span className="text-xs muted font-normal">
                    This text will be spoken by the local computer voice.
                  </span>
                </label>
                <label className="mt-4">
                  Source reference
                  <input
                    maxLength={250}
                    value={currentSlide.source_ref}
                    onChange={(e) => slideEdit({ source_ref: e.target.value })}
                  />
                </label>
                <button
                  className="text-button danger mt-5"
                  disabled={slides.length <= 1}
                  onClick={() => {
                    setDraft({
                      ...draft,
                      payload: {
                        slides: slides.filter((_, i) => i !== slideIndex),
                      },
                    });
                    setSlideIndex(Math.max(0, slideIndex - 1));
                  }}
                >
                  <Trash2 size={14} />
                  Remove this slide
                </button>
              </div>
            )}
          </div>
        )}
      </fieldset>
      {asset.kind === "video" && asset.has_video && !dirty && (
        <div className="panel p-6 mt-6">
          <h2 className="section-title mb-4">
            <Film size={18} />
            Your rendered lesson
          </h2>
          <video
            key={`${asset.id}-${asset.version}`}
            controls
            preload="metadata"
            className="w-full rounded-xl bg-black"
            src={`/api/components/${asset.id}/video?v=${asset.version}`}
          />
          <a
            className="text-button mt-4"
            href={`/api/components/${asset.id}/video`}
            download
          >
            <Download size={16} />
            Download MP4
          </a>
        </div>
      )}
      <div className="editor-actions panel">
        <div className="text-sm muted flex items-center gap-2">
          <FileCheck2 size={18} />
          {dirty
            ? "Unsaved changes · approval will reset"
            : asset.status === "approved"
              ? "Visible in student preview"
              : "Only approved content is visible to students"}
        </div>
        <div className="flex flex-wrap gap-3">
          {asset.status === "approved" && !dirty ? (
            <button
              className="button secondary"
              disabled={locked}
              onClick={() => action("unpublish")}
            >
              <Undo2 size={16} />
              Unpublish
            </button>
          ) : (
            <>
              {asset.kind === "video" && (
                <button
                  className="button secondary"
                  disabled={locked || !slides.length}
                  onClick={() => action("render")}
                >
                  {busy === "render" ? (
                    <Busy />
                  ) : (
                    <>
                      <Play size={16} />
                      {asset.has_video ? "Render again" : "Render video"}
                    </>
                  )}
                </button>
              )}
              <button
                className="button primary"
                disabled={
                  locked ||
                  asset.status === "failed" ||
                  (asset.kind === "video" && (!asset.has_video || dirty))
                }
                onClick={() => action("approve")}
              >
                {busy === "approve" ? (
                  <Busy />
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    Approve {asset.kind === "video" ? "video" : "quiz"}
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
