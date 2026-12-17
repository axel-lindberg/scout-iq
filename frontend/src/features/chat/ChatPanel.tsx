import { useEffect, useId, useRef, useState } from "react";
import type { ToolCall } from "../../api/endpoints";
import { useChat, useStatus } from "../../api/queries";
import { formatToolCall } from "../../lib/format";
import { teamContext, useSavedTeam } from "../../lib/teamStore";
import { Link } from "react-router";

const SUGGESTIONS = ["Who should I captain?", "Best defenders under £5m?", "Any Arsenal injuries?"];
const GREETING =
  "Ask me about captains, transfers or injuries. I answer from the model's predictions and the latest FPL news.";

interface Message {
  id: number;
  role: "user" | "assistant" | "error";
  text: string;
  tools?: ToolCall[];
}

function Bubble({ m }: { m: Message }) {
  if (m.role === "user") {
    return (
      <div className="max-w-[88%] self-end rounded-[18px] rounded-br-md bg-accent-fill px-3.5 py-2 whitespace-pre-wrap text-on-accent">
        <span className="sr-only">You: </span>
        {m.text}
      </div>
    );
  }
  if (m.role === "error") {
    return (
      <div role="alert" className="max-w-[88%] self-start rounded-[18px] rounded-bl-md bg-bad-soft px-3.5 py-2 text-bad">
        Error: {m.text}
      </div>
    );
  }
  return (
    <div className="max-w-[88%] self-start rounded-[18px] rounded-bl-md bg-surface-2 px-3.5 py-2">
      <span className="sr-only">Scout: </span>
      <div className="whitespace-pre-wrap">{m.text}</div>
      {m.tools && m.tools.length > 0 && (
        <div className="mt-2 border-t border-divider pt-1.5">
          <p className="ui-caption text-[11px]">Tools used</p>
          <ol className="mt-0.5 space-y-0.5 font-mono text-[11px] text-muted">
            {m.tools.map((t, i) => (
              <li key={i} className="break-words">
                {formatToolCall(t)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

interface Props {
  suggestions?: readonly string[];
  /** Shown as a close button in the header (the floating chat). */
  onClose?: () => void;
  /** Focus the question box when this turns true (the panel was opened). */
  focusInput?: boolean;
}

/** The scout chat: suggestions, the conversation and a question box, filling its container. */
export function ChatPanel({ suggestions = SUGGESTIONS, onClose, focusInput = false }: Props) {
  const status = useStatus();
  const team = useSavedTeam();
  const chat = useChat();
  const enabled = status.data?.chat_available === true;

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const sessionId = useRef<string | null>(null); // the backend keeps one agent (with memory) per session
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const add = (m: Omit<Message, "id">) => {
    const id = nextId.current++;
    setMessages((ms) => [...ms, { ...m, id }]);
  };

  useEffect(() => {
    if (focusInput) inputRef.current?.focus();
  }, [focusInput]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, chat.isPending]);

  async function ask(text: string) {
    const message = text.trim();
    if (!enabled || chat.isPending || !message) return;
    add({ role: "user", text: message });
    setInput("");
    try {
      const res = await chat.mutateAsync({
        message,
        session_id: sessionId.current,
        ...(team ? { team: teamContext(team) } : {}), // the agent can analyse it with analyze_my_team
      });
      sessionId.current = res.session_id;
      add({ role: "assistant", text: res.answer, tools: res.tools });
    } catch (e) {
      add({ role: "error", text: e instanceof Error ? e.message : String(e) });
    }
    inputRef.current?.focus();
  }

  const busy = chat.isPending;
  const disabled = !enabled || busy;

  return (
    <section aria-labelledby="chat-h" className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-3">
        <h2 id="chat-h" className="text-[20px] font-semibold tracking-[-0.02em]">
          Ask the scout
        </h2>
        {onClose && (
          <button type="button" className="ui-press grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-hover hover:text-ink" aria-label="Close the chat" onClick={onClose}>
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4">
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      <div className="mt-3 mb-3 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" className="ui-tag ui-press px-3 py-1.5 text-[12px] hover:bg-surface-3 disabled:opacity-50" disabled={disabled} onClick={() => void ask(s)}>
            {s}
          </button>
        ))}
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="-mx-1 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-1 py-1 text-[14px] leading-[1.45] motion-safe:scroll-smooth"
      >
        {status.isPending && <p className="text-muted">Connecting…</p>}
        {status.error && <p className="rounded-media bg-warn-soft px-3.5 py-2.5 text-[14px]">Chat is unavailable: couldn't reach the server.</p>}
        {status.data && !enabled && (
          <p className="rounded-media bg-warn-soft px-3.5 py-2.5 text-[14px]">
            Chat is off: add <code className="font-mono text-[13px]">OPENAI_API_KEY</code> to <code className="font-mono text-[13px]">.env</code> and
            restart the server.
          </p>
        )}
        {enabled && <Bubble m={{ id: 0, role: "assistant", text: GREETING }} />}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
        {busy && (
          <div className="self-start rounded-[18px] rounded-bl-md bg-surface-2 px-3.5 py-2 text-muted">
            Thinking<span className="motion-safe:animate-pulse">…</span>
          </div>
        )}
      </div>

      <p className="mt-3 text-[12px] text-muted">
        {team ? (
          <>
            Using your team{team.entry ? ` “${team.entry.team_name}”` : ""}
            {team.plan?.transfers ? ` with your ${team.plan.transfers} saved transfer${team.plan.transfers > 1 ? "s" : ""}` : ""} for questions
            about it.{" "}
            <Link to="/my-team" className="underline underline-offset-2 hover:text-ink">
              Edit
            </Link>
          </>
        ) : (
          <>
            Want advice on your own squad?{" "}
            <Link to="/my-team" className="underline underline-offset-2 hover:text-ink">
              Load your team
            </Link>
          </>
        )}
      </p>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Question
        </label>
        <input
          id={inputId}
          ref={inputRef}
          className="ui-input min-w-0 flex-1"
          autoComplete="off"
          maxLength={1000}
          placeholder="Ask about captains, transfers, injuries…"
          value={input}
          disabled={!enabled}
          onChange={(e) => {
            setInput(e.target.value);
          }}
        />
        <button type="submit" className="ui-btn" disabled={disabled || !input.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
