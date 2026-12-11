// Copyright (c) 2026 Zainab Alawi. All rights reserved.

// The AI guide (chat widget and terminal). POST /api/ask streams the answer back as
// Server-Sent Events, so the text appears while Gemini is still writing it.

import { API_URL, ApiError } from "./http";

/** Must match AskController.MaxQuestionLength / MaxHistoryTurns in the backend. */
export const MAX_QUESTION_LENGTH = 500;
export const MAX_HISTORY_TURNS = 6;

export type AskTurn = { role: "user" | "assistant"; text: string };
/** Where an answer came from. anchor is "#experience", "#project-<slug>", "/playground", … */
export type AskSource = { type: string; title: string; anchor: string };
export type AskAnswer = { answer: string; sources: AskSource[] };

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "sources"; sources: AskSource[] }
  | { type: "done" }
  | { type: "error"; message: string };

/**
 * The AI guide is resting (today's free quota, or the site's own daily limit, is used up)
 * until `resetsAt` (an ISO time; Gemini's quota resets at midnight Pacific time).
 */
export class AiRestingError extends ApiError {
  constructor(
    message: string,
    public resetsAt: string
  ) {
    super(503, message ? [message] : [], "The AI guide is resting");
  }
}

/** Is the AI guide answering today? (GET /api/ask/status: no numbers, only yes/no and the reset.) */
export async function getAskStatus(): Promise<{ available: boolean; resetsAt: string }> {
  const res = await fetch(`${API_URL}/api/ask/status`, { cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, [], `GET /api/ask/status failed: ${res.status}`);
  return res.json();
}

/**
 * Asks a question. `onText` is called with the answer so far each time more arrives.
 * `locale` is the page's language: the AI answers in the question's language and falls back
 * to this one; the backend's error messages come in it too.
 * Throws ApiError: 400 too long, 429 rate limited, 503 AI unavailable (details[0] says why);
 * AiRestingError when the 503 is the day's quota (or limit) being used up.
 */
export async function streamAsk(
  question: string,
  history: AskTurn[],
  onText: (answerSoFar: string) => void,
  signal?: AbortSignal,
  locale = "en"
): Promise<AskAnswer> {
  const res = await fetch(`${API_URL}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify({ question, history: history.slice(-MAX_HISTORY_TURNS), locale }),
    signal,
  });
  if (!res.ok || !res.body) {
    let body: { message?: string; reason?: string; resetsAt?: string } | undefined;
    try {
      body = await res.json();
    } catch {
      // no JSON body
    }
    const message = body?.message;
    if (res.status === 503 && body?.reason === "resting" && body.resetsAt)
      throw new AiRestingError(message ?? "", body.resetsAt);
    throw new ApiError(res.status, message ? [message] : [], `POST /api/ask failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let sources: AskSource[] = [];

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // Events are separated by a blank line; keep a half-received one for the next read.
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const raw of events) {
      const data = raw
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (!data) continue;
      const event = JSON.parse(data) as StreamEvent;
      if (event.type === "delta") {
        answer += event.text;
        onText(answer);
      } else if (event.type === "sources") {
        sources = event.sources;
      } else if (event.type === "error") {
        throw new ApiError(502, [event.message], event.message);
      }
    }
  }
  return { answer: answer.trim(), sources };
}

/** The chat's error sentences, in the page's language (the "chat" strings). */
export type AskErrorText = {
  rateLimited: string;
  tooLong: (max: number) => string;
  unreachable: string;
};

/** A short, friendly line for any failure from streamAsk. */
export function askErrorMessage(err: unknown, text: AskErrorText): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return text.rateLimited;
    if (err.status === 400) return text.tooLong(MAX_QUESTION_LENGTH);
    // The backend's own explanation (AI resting, busy, ...), already in the page's language.
    if (err.details[0]) return err.details[0];
  }
  return text.unreachable;
}
