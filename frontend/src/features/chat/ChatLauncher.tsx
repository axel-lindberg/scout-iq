import { useEffect, useId, useRef, useState } from "react";
import { useStatus } from "../../api/queries";
import { ChatPanel } from "./ChatPanel";

/**
 * The scout chat as a round button in the bottom-right corner. It opens a panel above the button
 * (full screen on phones). The panel stays mounted while closed, so the conversation is kept.
 * Hidden entirely unless the server says chat is available (the deployed build has no AI).
 */
export function ChatLauncher({ suggestions }: { suggestions?: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const status = useStatus();

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (status.data?.chat_available !== true) return null;

  return (
    <>
      <div
        id={panelId}
        role="dialog"
        aria-label="Ask the scout"
        hidden={!open}
        className="ui-card fixed inset-0 z-40 rounded-none p-5 shadow-[0_24px_64px_rgb(0_0_0/0.5)] sm:inset-auto sm:right-6 sm:bottom-24 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[400px] sm:rounded-card sm:p-6"
      >
        <ChatPanel suggestions={suggestions} onClose={close} focusInput={open} />
      </div>
      <button
        ref={button}
        type="button"
        aria-label={open ? "Close the chat" : "Ask the scout"}
        aria-expanded={open}
        aria-controls={panelId}
        className={`ui-press fixed right-5 bottom-5 z-40 size-14 place-items-center rounded-full bg-accent-fill text-on-accent shadow-[0_8px_24px_rgb(0_0_0/0.45)] transition-colors duration-300 hover:bg-accent sm:right-6 sm:bottom-6 ${open ? "hidden sm:grid" : "grid"}`}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
      >
        {open ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6">
            <path
              d="M12 4c-4.97 0-9 3.36-9 7.5 0 2.06 1 3.93 2.62 5.29-.17 1.33-.77 2.53-1.62 3.46 1.9-.08 3.62-.7 4.9-1.66 1 .26 2.04.41 3.1.41 4.97 0 9-3.36 9-7.5S16.97 4 12 4z"
              fill="currentColor"
            />
          </svg>
        )}
      </button>
    </>
  );
}
