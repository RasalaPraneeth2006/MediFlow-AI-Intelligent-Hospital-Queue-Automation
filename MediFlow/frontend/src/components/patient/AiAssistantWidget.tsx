"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  Minus,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { api, errorMessage, type AiMessage, type AiQuota } from "@/lib/api";
import { cn } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const POS_KEY = "mediflow.ai.pos.v1";
const WIN_KEY = "mediflow.ai.win.v1";
const FAB_SIZE = 56;
const EDGE_GAP = 12;
const MIN_W = 300;
const MIN_H = 360;
const DEFAULT_W = 392;
const DEFAULT_H = 560;

type Pos = { x: number; y: number };
type WinRect = { x: number; y: number; w: number; h: number };
type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

function clampPos(pos: Pos): Pos {
  if (typeof window === "undefined") return pos;
  const maxX = Math.max(EDGE_GAP, window.innerWidth - FAB_SIZE - EDGE_GAP);
  const bottomSafe = window.innerWidth < 640 ? 78 : EDGE_GAP;
  const maxY = Math.max(EDGE_GAP, window.innerHeight - FAB_SIZE - bottomSafe);
  return {
    x: Math.min(Math.max(EDGE_GAP, pos.x), maxX),
    y: Math.min(Math.max(EDGE_GAP, pos.y), maxY),
  };
}

function clampWin(r: WinRect): WinRect {
  if (typeof window === "undefined") return r;
  const maxW = Math.max(MIN_W, window.innerWidth - EDGE_GAP * 2);
  const maxH = Math.max(MIN_H, window.innerHeight - EDGE_GAP * 2);
  const w = Math.min(Math.max(MIN_W, r.w), maxW);
  const h = Math.min(Math.max(MIN_H, r.h), maxH);
  const x = Math.min(Math.max(EDGE_GAP, r.x), Math.max(EDGE_GAP, window.innerWidth - w - EDGE_GAP));
  const y = Math.min(Math.max(EDGE_GAP, r.y), Math.max(EDGE_GAP, window.innerHeight - h - EDGE_GAP));
  return { x, y, w, h };
}

function defaultWin(): WinRect {
  if (typeof window === "undefined") return { x: 24, y: 24, w: DEFAULT_W, h: DEFAULT_H };
  const w = Math.min(DEFAULT_W, window.innerWidth - EDGE_GAP * 2);
  const h = Math.min(DEFAULT_H, window.innerHeight - EDGE_GAP * 2);
  return clampWin({
    x: window.innerWidth - w - 20,
    y: window.innerHeight - h - 20,
    w,
    h,
  });
}

function defaultPos(): Pos {
  if (typeof window === "undefined") return { x: 24, y: 24 };
  const bottomSafe = window.innerWidth < 640 ? 84 : 24;
  return clampPos({
    x: window.innerWidth - FAB_SIZE - 24,
    y: window.innerHeight - FAB_SIZE - bottomSafe,
  });
}

/** Safe inline markdown renderer (**bold**, _italic_, `code`) — no dangerouslySetInnerHTML. */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-ink-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("_") && part.endsWith("_")) {
      return (
        <em key={idx} className="italic text-ink-500">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function MessageContent({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function AiAssistantWidget() {
  const { lang, t } = useI18n();
  const [mounted, setMounted] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const [win, setWin] = useState<WinRect>({ x: 24, y: 24, w: DEFAULT_W, h: DEFAULT_H });
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [initialized, setInitialized] = useState(false);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const winDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const winResizeRef = useRef<{ startX: number; startY: number; orig: WinRect; dir: ResizeDir } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Restore saved button & window position/size and keep inside viewport on resize
  useEffect(() => {
    let initial = defaultPos();
    let initialWin = defaultWin();
    try {
      const saved = localStorage.getItem(POS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Pos>;
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          initial = clampPos({ x: parsed.x, y: parsed.y });
        }
      }
      const savedWin = localStorage.getItem(WIN_KEY);
      if (savedWin) {
        const pw = JSON.parse(savedWin) as Partial<WinRect>;
        if (
          typeof pw.x === "number" &&
          typeof pw.y === "number" &&
          typeof pw.w === "number" &&
          typeof pw.h === "number"
        ) {
          initialWin = clampWin({ x: pw.x, y: pw.y, w: pw.w, h: pw.h });
        }
      }
    } catch {
      // ignore
    }
    setPos(initial);
    setWin(initialWin);
    setIsDesktop(window.innerWidth >= 640);
    setMounted(true);

    const onResize = () => {
      setIsDesktop(window.innerWidth >= 640);
      setPos((p) => clampPos(p));
      setWin((w) => clampWin(w));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const loadConversation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.ai.conversation(lang);
      setConvId(res.conversation.id);
      setMessages(res.conversation.messages);
      setQuota(res.quota);
      setInitialized(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (isOpen && !initialized) {
      loadConversation();
    }
  }, [isOpen, initialized, loadConversation]);

  // Auto-scroll to bottom on new replies; keep top visible when only the welcome message is shown
  useEffect(() => {
    if (isOpen && !isMinimized && scrollRef.current) {
      if (messages.length <= 1 && !sending) {
        scrollRef.current.scrollTop = 0;
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, [messages, sending, isOpen, isMinimized]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, isMinimized]);

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
    }
    if (d.moved) {
      setPos(clampPos({ x: d.origX + dx, y: d.origY + dy }));
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (d.moved) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(pos));
      } catch {
        // ignore
      }
    } else {
      setIsOpen(true);
      setIsMinimized(false);
    }
  };

  // Dragging the chat window by its teal header
  const onWinHeaderDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isDesktop) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    winDragRef.current = { startX: e.clientX, startY: e.clientY, origX: win.x, origY: win.y };
  };

  const onWinHeaderMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = winDragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    setWin((prev) => clampWin({ ...prev, x: d.origX + dx, y: d.origY + dy }));
  };

  const onWinHeaderUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (!winDragRef.current) return;
    winDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setWin((curr) => {
      try {
        localStorage.setItem(WIN_KEY, JSON.stringify(curr));
      } catch {
        // ignore
      }
      return curr;
    });
  };

  // Resizing the chat window from any edge or corner handle
  const onResizeDown = (dir: ResizeDir) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    winResizeRef.current = { startX: e.clientX, startY: e.clientY, orig: win, dir };
  };

  const onResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = winResizeRef.current;
    if (!r) return;
    const dx = e.clientX - r.startX;
    const dy = e.clientY - r.startY;
    let { x, y, w, h } = r.orig;

    if (r.dir.includes("e")) w = r.orig.w + dx;
    if (r.dir.includes("s")) h = r.orig.h + dy;
    if (r.dir.includes("w")) {
      const nextW = Math.max(MIN_W, r.orig.w - dx);
      x = r.orig.x + (r.orig.w - nextW);
      w = nextW;
    }
    if (r.dir.includes("n")) {
      const nextH = Math.max(MIN_H, r.orig.h - dy);
      y = r.orig.y + (r.orig.h - nextH);
      h = nextH;
    }
    setWin(clampWin({ x, y, w, h }));
  };

  const onResizeUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!winResizeRef.current) return;
    winResizeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setWin((curr) => {
      try {
        localStorage.setItem(WIN_KEY, JSON.stringify(curr));
      } catch {
        // ignore
      }
      return curr;
    });
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text) {
      setError(t("ai.emptyError"));
      return;
    }
    if (sending) return;
    setError(null);
    if (!textOverride) setInput("");

    const optimistic: AiMessage = {
      id: -Date.now(),
      role: "user",
      content: text,
      intent: null,
      is_emergency: false,
      meta: {},
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setSending(true);
    try {
      const res = await api.ai.chat({
        message: text,
        conversation_id: convId,
        language: lang,
      });
      setConvId(res.conversation_id);
      setQuota(res.quota);
      setMessages((prev) => [...prev, res.reply]);
    } catch (e) {
      setError(errorMessage(e) || t("ai.networkError"));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  const handleConfirm = async (confirm: boolean) => {
    if (!convId || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.ai.confirm({ conversation_id: convId, confirm, language: lang });
      setQuota(res.quota);
      setMessages((prev) => [...prev, res.reply]);
    } catch (e) {
      setError(errorMessage(e) || t("ai.networkError"));
    } finally {
      setSending(false);
    }
  };

  const handleNewChat = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.ai.newConversation(lang);
      setConvId(res.conversation.id);
      setMessages(res.conversation.messages);
      setQuota(res.quota);
    } catch (e) {
      setError(errorMessage(e) || t("ai.networkError"));
    } finally {
      setLoading(false);
    }
  };

  if (!mounted) return null;

  const lastMessageId = messages[messages.length - 1]?.id;

  return (
    <div className="no-print">
      {/* Floating draggable circular teal sparkle button */}
      {(!isOpen || isMinimized) && (
        <button
          type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title={t("ai.tooltip")}
          aria-label={t("ai.tooltip")}
          style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${FAB_SIZE}px`, height: `${FAB_SIZE}px` }}
          className={cn(
            "ai-fab-ring fixed z-50 grid touch-none select-none place-items-center rounded-full",
            "bg-gradient-to-br from-brand-500 to-brand-700 text-white ring-4 ring-brand-200/70",
            "transition-transform hover:scale-105 active:scale-95 cursor-grab active:cursor-grabbing",
          )}
        >
          <Sparkles className="size-6" aria-hidden />
          {isMinimized && messages.length > 1 && (
            <span className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-white bg-emerald-400" aria-hidden />
          )}
        </button>
      )}

      {/* Chat Window */}
      {isOpen && !isMinimized && (
        <section
          role="dialog"
          aria-label={t("ai.title")}
          style={
            isDesktop
              ? {
                  left: `${win.x}px`,
                  top: `${win.y}px`,
                  width: `${win.w}px`,
                  height: `${win.h}px`,
                }
              : undefined
          }
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-white shadow-[var(--shadow-lift)]",
            "inset-x-2 bottom-2 top-16 rounded-2xl border border-slate-200/90",
            "sm:inset-auto",
          )}
        >
          {/* Resize handles (desktop/tablet) */}
          {isDesktop && (
            <>
              <div onPointerDown={onResizeDown("n")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute inset-x-3 top-0 z-20 h-1.5 cursor-ns-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("s")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute inset-x-3 bottom-0 z-20 h-1.5 cursor-ns-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("w")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute inset-y-3 left-0 z-20 w-1.5 cursor-ew-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("e")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute inset-y-3 right-0 z-20 w-1.5 cursor-ew-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("nw")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute left-0 top-0 z-30 size-3.5 cursor-nwse-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("ne")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute right-0 top-0 z-30 size-3.5 cursor-nesw-resize touch-none" aria-hidden />
              <div onPointerDown={onResizeDown("sw")} onPointerMove={onResizeMove} onPointerUp={onResizeUp} className="absolute bottom-0 left-0 z-30 size-3.5 cursor-nesw-resize touch-none" aria-hidden />
              <div
                onPointerDown={onResizeDown("se")}
                onPointerMove={onResizeMove}
                onPointerUp={onResizeUp}
                title="Drag to resize"
                className="absolute bottom-0 right-0 z-30 grid size-4 cursor-nwse-resize touch-none place-items-end p-0.5 text-slate-400 hover:text-brand-600"
                aria-hidden
              >
                <svg viewBox="0 0 10 10" className="size-2.5">
                  <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </div>
            </>
          )}

          {/* Teal Header (drag handle on desktop/tablet) */}
          <header
            onPointerDown={onWinHeaderDown}
            onPointerMove={onWinHeaderMove}
            onPointerUp={onWinHeaderUp}
            title={isDesktop ? "Drag to move" : undefined}
            className={cn(
              "flex select-none items-center justify-between gap-2 bg-gradient-to-r from-brand-700 to-brand-600 px-4 py-3 text-white",
              isDesktop && "cursor-grab touch-none active:cursor-grabbing",
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-bold leading-tight">{t("ai.title")}</h2>
                <p className="flex items-center gap-1.5 text-[11px] text-brand-100">
                  <span className="size-2 rounded-full bg-emerald-300" aria-hidden />
                  <span className="truncate">{t("ai.subtitle")}</span>
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleNewChat}
                disabled={loading || sending}
                title={t("ai.newChat")}
                aria-label={t("ai.newChat")}
                className="rounded-lg p-1.5 text-brand-100 hover:bg-white/15 hover:text-white disabled:opacity-50"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                title={t("ai.minimize")}
                aria-label={t("ai.minimize")}
                className="rounded-lg p-1.5 text-brand-100 hover:bg-white/15 hover:text-white"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title={t("ai.close")}
                aria-label={t("ai.close")}
                className="rounded-lg p-1.5 text-brand-100 hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </header>

          {/* Daily Quota Bar */}
          {quota && (
            <div className="flex items-center justify-between border-b border-slate-100 bg-brand-50/50 px-4 py-1.5 text-[11px] text-brand-900">
              <span className="font-medium">
                {t("ai.quotaLeft", { remaining: quota.remaining, limit: quota.limit })}
              </span>
              <span className="text-ink-500">112 · Emergency</span>
            </div>
          )}

          {/* Conversation Body */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {loading && messages.length === 0 ? (
              <p className="py-10 text-center text-sm text-ink-500">{t("common.loading")}</p>
            ) : (
              messages.map((m) => {
                const isUser = m.role === "user";
                const pending = m.meta?.pending_action;
                const showConfirm = Boolean(pending && m.id === lastMessageId);
                const links = Array.isArray(m.meta?.links) ? m.meta.links : [];
                const suggestions = Array.isArray(m.meta?.suggestions) && m.id === lastMessageId ? m.meta.suggestions : [];

                return (
                  <div key={m.id} className={cn("flex flex-col", isUser ? "items-end" : "items-start")}>
                    <div
                      className={cn(
                        "max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-sm",
                        isUser
                          ? "rounded-br-sm bg-brand-100 text-ink-900"
                          : m.is_emergency
                            ? "rounded-bl-sm border-2 border-red-300 bg-red-50 text-red-950"
                            : "rounded-bl-sm bg-sky-tint text-ink-900",
                      )}
                    >
                      {m.is_emergency && (
                        <p className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          <AlertTriangle className="size-3" aria-hidden />
                          {t("ai.emergencyBadge")}
                        </p>
                      )}
                      <MessageContent content={m.content} />

                      {/* Pending Appointment Confirmation Controls */}
                      {showConfirm && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-brand-200/70 pt-2.5">
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => handleConfirm(true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                          >
                            <Check className="size-3.5" aria-hidden />
                            {t("ai.confirmAction")}
                          </button>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => handleConfirm(false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {t("ai.cancelAction")}
                          </button>
                        </div>
                      )}

                      {/* Quick links returned by backend */}
                      {links.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {links.map((lnk, idx) => (
                            <Link
                              key={idx}
                              href={lnk.href}
                              onClick={() => setIsMinimized(true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-white"
                            >
                              {lnk.label}
                              <ArrowRight className="size-3" aria-hidden />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Quick suggestions */}
                    {suggestions.length > 0 && (
                      <div className="mt-2 flex max-w-[92%] flex-wrap gap-1.5">
                        {suggestions.map((s, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => sendMessage(s)}
                            disabled={sending}
                            className="rounded-full border border-brand-200 bg-white px-2.5 py-1 text-xs font-medium text-brand-800 transition hover:bg-brand-50 disabled:opacity-50"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-sky-tint px-3.5 py-2.5 text-xs text-ink-500">
                  <span className="inline-flex gap-1" aria-hidden>
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-600 [animation-delay:-0.2s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-600 [animation-delay:-0.1s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand-600" />
                  </span>
                  {t("ai.thinking")}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5">
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={1500}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t("ai.placeholder")}
              disabled={sending}
              aria-label={t("ai.placeholder")}
              className="h-10 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-ink-900 placeholder:text-ink-300 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label={t("ai.send")}
              title={t("ai.send")}
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white transition hover:bg-brand-800 disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
