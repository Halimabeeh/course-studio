"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Film,
  FileQuestion,
  ArrowRight,
} from "lucide-react";
import { api, send, type Asset, type Course } from "./types";
import { Busy } from "./ui";
type Result = {
  score: number;
  total: number;
  results: {
    correct: boolean;
    correct_option_index: number;
    explanation: string;
    source_ref: string;
  }[];
};
export default function Student({
  cid,
  back,
}: {
  cid: string;
  back: () => void;
}) {
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Asset | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Course>(`/student/courses/${cid}`)
      .then(setCourse)
      .catch((e) => setError(e.message));
  }, [cid]);
  function open(a: Asset) {
    setSelected(a);
    setAnswers(new Array(a.payload.questions?.length || 0).fill(-1));
    setResult(null);
    setError("");
  }
  async function submit() {
    if (!selected) return;
    setBusy(true);
    try {
      setResult(
        await api<Result>(
          `/student/components/${selected.id}/attempt`,
          send({ answers, version: selected.version }),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="animate-in">
      <button
        className="back-link mb-6"
        onClick={
          selected
            ? () => {
                setSelected(null);
                setError("");
              }
            : back
        }
      >
        <ArrowLeft size={16} />
        {selected ? "Back to lessons" : "Back to instructor workspace"}
      </button>
      <div className="notice mb-6">
        Student preview · This shows the approved content a learner can access.
        It is not a separate signed-in account.
      </div>
      {error && (
        <div className="error mb-5" role="alert">
          {error}
        </div>
      )}
      {!course && !error ? (
        <Busy text="Loading your course…" />
      ) : (
        <>
          <div className="eyebrow mb-3">{course?.id} / LEARNING SPACE</div>
          <h1 className="page-title">{selected?.title || course?.name}</h1>
          <p className="muted mt-3 mb-8">
            {selected
              ? selected.kind === "quiz"
                ? "Take your time. Answer every question, then check your understanding."
                : "Watch the lesson at your own pace."
              : course?.description || "Your next discovery starts here."}
          </p>
          {selected ? (
            <>
              {selected.mode === "demo" && (
                <div className="notice mb-5">
                  Demo material · Created from source extracts and reviewed by
                  the instructor.
                </div>
              )}
              {selected.kind === "video" ? (
                <video
                  controls
                  className="w-full rounded-2xl bg-black"
                  src={`/api/student/components/${selected.id}/video`}
                />
              ) : (
                <div className="space-y-5">
                  {result && (
                    <div className="result-panel">
                      <CheckCircle2 size={28} />
                      <div>
                        <h2 className="text-2xl font-semibold">
                          {result.score} out of {result.total}
                        </h2>
                        <p>Review the explanations below to keep learning.</p>
                      </div>
                    </div>
                  )}
                  {selected.payload.questions?.map((q, i) => (
                    <section className="panel p-6" key={i}>
                      <div className="eyebrow mb-3">QUESTION {i + 1}</div>
                      <h2 className="text-lg font-semibold mb-5">
                        {q.question}
                      </h2>
                      <div className="space-y-3">
                        {q.options.map((option, j) => (
                          <label
                            key={j}
                            className={`student-option ${answers[i] === j ? "chosen" : ""} ${result && result.results[i].correct_option_index === j ? "right-answer" : ""}`}
                          >
                            <input
                              type="radio"
                              name={`answer-${i}`}
                              checked={answers[i] === j}
                              disabled={!!result}
                              onChange={() =>
                                setAnswers(
                                  answers.map((a, k) => (i === k ? j : a)),
                                )
                              }
                            />
                            <span className="option-letter">{"ABCD"[j]}</span>
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                      {result && (
                        <div className="mt-5 text-sm border-t border-[var(--line)] pt-4">
                          <strong>
                            {result.results[i].correct
                              ? "Correct."
                              : "Keep learning."}
                          </strong>{" "}
                          {result.results[i].explanation}
                          <p className="muted mt-2">
                            {result.results[i].source_ref}
                          </p>
                        </div>
                      )}
                    </section>
                  ))}
                  {!result ? (
                    <button
                      className="button primary"
                      disabled={busy || answers.includes(-1)}
                      onClick={submit}
                    >
                      {busy ? (
                        <Busy />
                      ) : (
                        <>
                          <CheckCircle2 size={17} />
                          Check my answers
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      className="button secondary"
                      onClick={() => open(selected)}
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}
            </>
          ) : course?.components?.length ? (
            <div className="grid md:grid-cols-2 gap-5">
              {course.components.map((a) => (
                <button
                  className="panel lesson-card text-left"
                  key={a.id}
                  onClick={() => open(a)}
                >
                  <div className={`asset-icon ${a.kind}`}>
                    {a.kind === "video" ? (
                      <Film size={23} />
                    ) : (
                      <FileQuestion size={23} />
                    )}
                  </div>
                  <div className="eyebrow mt-5 mb-2">
                    {a.kind === "quiz" ? "KNOWLEDGE CHECK" : "VIDEO LESSON"}
                  </div>
                  <h2 className="text-xl font-semibold">{a.title}</h2>
                  <div className="flex justify-between items-center mt-6 text-sm">
                    <span>
                      {a.kind === "quiz"
                        ? `${a.payload.questions?.length} questions`
                        : "Watch lesson"}
                    </span>
                    <ArrowRight size={18} />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state panel">
              <BookOpen size={32} />
              <h2>No lessons published yet</h2>
              <p>Approved quizzes and videos will appear here.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
