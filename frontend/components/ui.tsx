"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X, LoaderCircle } from "lucide-react";
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-label={title}
    >
      <div className="p-7">
        <div className="flex justify-between items-center gap-4 mb-6">
          <h2 className="text-2xl font-semibold">{title}</h2>
          <button
            type="button"
            className="icon-button"
            onClick={close}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Badge({ status }: { status: string }) {
  const names: Record<string, string> = {
    approved: "Approved",
    pending_review: "Needs review",
    generating: "Generating",
    rendering: "Rendering",
    failed: "Needs attention",
  };
  return (
    <span className={`badge ${status}`}>
      <span className="status-dot" />
      {names[status] || status}
    </span>
  );
}
export function Busy({ text = "Working…" }: { text?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LoaderCircle size={16} className="animate-spin" />
      {text}
    </span>
  );
}
