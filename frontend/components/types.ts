export type Question = {
  question: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
  source_ref: string;
};
export type Slide = {
  title: string;
  layout: "title" | "bullets" | "steps" | "quote";
  bullets: string[];
  narration: string;
  source_ref: string;
};
export type Asset = {
  id: string;
  course_id: string;
  title: string;
  kind: "quiz" | "video";
  status: string;
  mode: string;
  payload: { questions?: Question[]; slides?: Slide[] };
  version: number;
  has_video: boolean;
  source_ids: string[];
  error: string | null;
  progress: string | null;
};
export type Source = {
  id: string;
  filename: string;
  pages: number;
  characters: number;
};
export type Course = {
  id: string;
  name: string;
  description: string;
  created_at: string;
  source_count?: number;
  component_count?: number;
  approved_count?: number;
  sources?: Source[];
  components?: Asset[];
};
export type Health = {
  gemini_configured: boolean;
  local_voice_available: boolean;
};
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status}).`;
    try {
      const data = await res.json();
      message =
        typeof data.detail === "string"
          ? data.detail
          : Array.isArray(data.detail)
            ? data.detail
                .map(
                  (e: { loc: string[]; msg: string }) =>
                    `${e.loc.slice(1).join(" ")}: ${e.msg}`,
                )
                .join("; ")
            : message;
    } catch {}
    throw new Error(message);
  }
  return res.json();
}
export const send = (body: unknown, method = "POST") => ({
  method,
  body: JSON.stringify(body),
});
