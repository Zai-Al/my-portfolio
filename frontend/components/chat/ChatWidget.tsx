// Copyright (c) 2026 Zainab Alawi. All rights reserved.

"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { localePath } from "@/i18n/routing";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FaPaperPlane, FaRobot } from "react-icons/fa";
import {
  AiRestingError,
  MAX_QUESTION_LENGTH,
  askErrorMessage,
  streamAsk,
  type AskSource,
  type AskTurn,
} from "@/lib/api/ask";
import { AI_GUIDE_EVENT, type AiGuideRequest } from "@/lib/aiGuide";
import { formatResetTime, markAiResting, useAiGuideStatus } from "@/lib/aiGuideStatus";
import { projectPath, slugFromHash } from "@/lib/site";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { FLOATING_WIDTH } from "@/components/ui/cardStyles";
import { useSlowHint } from "@/lib/useSlowHint";
import { track } from "@/lib/analytics";

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  sources?: AskSource[];
  /** Error replies aren't sent back to the AI as history. */
  error?: boolean;
};

type ChatWidgetProps = {
  /** From SiteSettings.FullName; the widget says "Ask about <first name>". */
  ownerName: string | null;
  /** Starter questions: the first few Guide titles (reorder guides in the admin portal to change them). */
  suggestions: string[];
  /**
   * On a project's page: the corner button becomes "Ask about this project" (purple, not
   * green) and asks this question the first time it opens the chat.
   */
  projectQuestion?: string;
};

let nextId = 1;

/**
 * The site's one AI guide: a chat panel written in the home page terminal's style (title
 * bar, mono text, ">" prompt). An "Ask AI" button in the bottom-right corner opens it; the home page terminal also
 * opens it (see lib/aiGuide.ts) when someone types a question there. Answers stream from
 * /api/ask (RAG over the site's own content) and end with links to where they came from.
 * Esc closes; the conversation stays until the page reloads.
 */
export default function ChatWidget({ ownerName, suggestions, projectQuestion }: ChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("chat");
  const locale = useLocale();
  const homePath = localePath(locale, "/");
  // Resting (today's free quota is used up): asked when the chat first opens, so it says so
  // before anyone types.
  const guide = useAiGuideStatus(open);
  const restingUntil = guide.resting ? formatResetTime(guide.resetsAt, locale) : null;

  const firstName = ownerName?.trim().split(/\s+/)[0] || null;
  const title = firstName ? t("askAbout", { name: firstName }) : t("askGuide");
  const buttonLabel = projectQuestion ? t("buttonProject") : t("button");

  // Waiting for the first words of an answer (the free server may be waking up).
  const waiting = busy && messages[messages.length - 1]?.text === "";
  const waking = useSlowHint(waiting, 5000);

  useFocusTrap(panelRef, open, () => setOpen(false));

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, open]);

  // Stop a half-finished answer if the visitor leaves the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Questions handed over from elsewhere on the page (the home page terminal).
  const onRequest = useEffectEvent((e: Event) => {
    const question = (e as CustomEvent<AiGuideRequest>).detail?.question;
    track("ai-guide-open", { from: "request" });
    setOpen(true);
    if (question) ask(question);
  });
  useEffect(() => {
    const handler = (e: Event) => onRequest(e);
    window.addEventListener(AI_GUIDE_EVENT, handler);
    return () => window.removeEventListener(AI_GUIDE_EVENT, handler);
  }, []);

  const update = (id: number, patch: Partial<Message>) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  async function ask(raw: string) {
    const question = raw.trim().slice(0, MAX_QUESTION_LENGTH);
    if (!question || busy || guide.resting) return;
    track("ai-question");

    const history: AskTurn[] = messages
      .filter((m) => !m.error && m.text)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }));
    const botId = nextId++;
    setMessages((prev) => [
      ...prev,
      { id: nextId++, role: "user", text: question },
      { id: botId, role: "assistant", text: "" },
    ]);
    setInput("");
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { answer, sources } = await streamAsk(
        question,
        history,
        (text) => update(botId, { text }),
        controller.signal,
        locale
      );
      update(botId, { text: answer || t("noAnswer"), sources });
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof AiRestingError) {
        // The resting notice below says it (with the time); no error bubble as well.
        markAiResting(err.resetsAt);
        setMessages((prev) => prev.filter((m) => m.id !== botId));
        return;
      }
      const message = askErrorMessage(err, {
        rateLimited: t("rateLimited"),
        tooLong: (max) => t("tooLong", { max }),
        unreachable: t("unreachable"),
      });
      update(botId, { text: message, error: true });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  // Source links: a project opens its own page; "#experience" and the like scroll to that
  // section of the home page. Other pages ("/playground") open in the current language.
  const sourceHref = (anchor: string) => {
    const slug = slugFromHash(anchor); // answers indexed before v3.7.0 still say "#project-…"
    if (slug) return projectPath(locale, slug);
    if (!anchor.startsWith("#")) return localePath(locale, anchor);
    return pathname === homePath ? anchor : `${homePath}${anchor}`;
  };
  function goTo(anchor: string) {
    setOpen(false);
    const href = sourceHref(anchor);
    if (!href.startsWith("#")) return router.push(href);
    document
      .getElementById(anchor.slice(1))
      ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }

  const pop = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 16, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: 16, scale: 0.98 },
      };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            track("ai-guide-open", { from: "button" });
            setOpen(true);
            // Only the first time: after that it just reopens the conversation.
            if (projectQuestion && messages.length === 0) ask(projectQuestion);
          }}
          aria-label={projectQuestion ? buttonLabel : title}
          title={projectQuestion ? buttonLabel : title}
          className={`fixed bottom-20 end-4 z-50 flex items-center gap-2 rounded-full border bg-panel/90 px-4 py-3 font-mono text-sm backdrop-blur transition-colors hover:bg-panel md:bottom-6 md:end-6 ${
            projectQuestion
              ? `justify-center ${FLOATING_WIDTH} border-aurora-purple/70 text-aurora-purple shadow-[0_8px_30px_-6px_rgba(124,108,255,0.5)] hover:border-aurora-purple`
              : "border-accent/60 text-accent shadow-[0_8px_30px_-6px_rgba(0,255,157,0.45)] hover:border-accent"
          }`}
        >
          <FaRobot className="h-5 w-5" aria-hidden />
          <span>{buttonLabel}</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            {...pop}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            className="fixed inset-x-2 bottom-2 z-50 flex h-[min(80dvh,560px)] flex-col overflow-hidden rounded-lg border border-border bg-panel/95 font-mono text-sm shadow-2xl backdrop-blur-md outline-none transition-colors focus-within:border-accent/60 md:inset-x-auto md:bottom-6 md:end-6 md:w-[420px]"
          >
            {/* Title bar, same as the home page terminal; the red dot closes. */}
            <div className="flex items-center gap-1.5 border-b border-border px-4 py-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                title={t("closeTitle")}
                className="group flex h-3 w-3 items-center justify-center rounded-full bg-red-500/70 hover:bg-red-500"
              >
                <span className="text-[9px] leading-none text-void opacity-0 group-hover:opacity-100">
                  ×
                </span>
              </button>
              <span className="h-3 w-3 rounded-full bg-yellow-500/70" />
              <span className="h-3 w-3 rounded-full bg-green-500/70" />
              <span dir="ltr" className="ms-3 truncate text-xs text-gray-400">
                guest@portfolio:~/ai-guide
              </span>
              <span className="ms-auto text-[10px] text-gray-500">{t("escHint")}</span>
            </div>
            <div className="flex items-center gap-3 border-b border-border bg-void/30 px-4 py-3">
              <Avatar size="lg" />
              <div className="min-w-0">
                <h2 className="truncate type-card-title text-white">{title}</h2>
                <p className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                  {t("tagline")}
                </p>
              </div>
            </div>

            <div
              ref={logRef}
              role="log"
              aria-live="polite"
              aria-busy={busy}
              className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
            >
              <Bot>
                <p className="text-gray-200">
                  {firstName ? t("greeting", { name: firstName }) : t("greetingNoName")}
                </p>
              </Bot>

              {messages.length === 0 && suggestions.length > 0 && !restingUntil && (
                <div className="flex flex-wrap gap-2 ps-9">
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => ask(q)}
                      dir="auto"
                      className="rounded-full border border-border px-3 py-1.5 text-start text-xs text-aurora-teal transition-colors hover:border-accent/60 hover:text-accent"
                    >
                      <span className="text-gray-500">$ </span>
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((m) =>
                m.role === "user" ? (
                  <p
                    key={m.id}
                    dir="auto"
                    className="ms-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-ee-sm border border-accent/30 bg-accent/10 px-3 py-2 text-accent"
                  >
                    <span className="text-accent/60">{"> "}</span>
                    {m.text}
                  </p>
                ) : (
                  <Bot key={m.id}>
                    {m.text === "" ? (
                      <Thinking waking={waking} />
                    ) : (
                      <p
                        dir="auto"
                        className={`whitespace-pre-wrap break-words leading-relaxed ${m.error ? "text-amber-300" : "text-gray-200"}`}
                      >
                        {m.text.replace(/\*\*/g, "")}
                        {busy && m.id === messages[messages.length - 1]?.id && <Cursor />}
                      </p>
                    )}
                    {!!m.sources?.length && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.sources.map((src) => (
                          <a
                            key={`${src.type}-${src.anchor}-${src.title}`}
                            href={sourceHref(src.anchor)}
                            onClick={(e) => {
                              e.preventDefault();
                              goTo(src.anchor);
                            }}
                            className="rounded border border-aurora-purple/40 px-2 py-0.5 text-[11px] text-aurora-purple transition-colors hover:border-aurora-purple hover:text-white"
                          >
                            ↗ {src.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </Bot>
                )
              )}

              {restingUntil && (
                <Bot>
                  <p dir="auto" className="leading-relaxed text-amber-300">
                    {t("resting", { time: restingUntil })}
                  </p>
                  <a
                    href={sourceHref("#contact")}
                    onClick={(e) => {
                      e.preventDefault();
                      goTo("#contact");
                    }}
                    className="mt-2 inline-block rounded border border-accent/40 px-2 py-0.5 text-[11px] text-accent transition-colors hover:border-accent"
                  >
                    ↗ {t("goToContact")}
                  </a>
                </Bot>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="flex items-center gap-2 border-t border-border px-3 py-3"
            >
              <div className="flex min-w-0 flex-1 items-center rounded-md border border-border bg-void/60 px-3 py-2 transition-colors focus-within:border-accent/60">
                <span className="me-2 text-accent" aria-hidden>
                  {">"}
                </span>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={MAX_QUESTION_LENGTH}
                  disabled={!!restingUntil}
                  placeholder={
                    restingUntil
                      ? t("restingPlaceholder", { time: restingUntil })
                      : busy
                        ? t("answering")
                        : t("placeholder")
                  }
                  aria-label={t("yourQuestion")}
                  dir="auto"
                  autoComplete="off"
                  className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-gray-500 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !input.trim() || !!restingUntil}
                aria-label={t("send")}
                className="rounded-md border border-accent/60 p-2.5 text-accent transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FaPaperPlane aria-hidden className="rtl:-scale-x-100" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** The robot's side of the chat: avatar on the left, message next to it. */
function Bot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Avatar />
      <div className="min-w-0 max-w-[88%] rounded-lg rounded-ss-sm border border-border bg-void/40 px-3 py-2">
        {children}
      </div>
    </div>
  );
}

function Avatar({ size = "sm" }: { size?: "sm" | "lg" }) {
  const box = size === "lg" ? "h-9 w-9" : "h-7 w-7";
  const icon = size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5";
  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center rounded-full border border-accent/50 bg-accent/10 text-accent`}
      aria-hidden
    >
      <FaRobot className={icon} />
    </span>
  );
}

function Cursor() {
  return (
    <span
      className="ms-0.5 inline-block h-[1em] w-[0.5em] translate-y-[2px] animate-pulse bg-accent/70 motion-reduce:animate-none"
      aria-hidden
    />
  );
}

function Thinking({ waking }: { waking: boolean }) {
  const t = useTranslations("chat");
  return (
    <div role="status" className="flex items-center gap-2 text-gray-400">
      <span className="flex gap-1" aria-hidden>
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent/70 motion-reduce:animate-none"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      <span className="text-xs">{waking ? t("waking") : t("thinking")}</span>
    </div>
  );
}
