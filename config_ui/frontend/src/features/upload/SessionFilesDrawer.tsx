import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SessionFilesDrawerMode = "manage" | "preview";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

type SessionFilesDrawerProps = {
  open: boolean;
  mode: SessionFilesDrawerMode;
  onClose: () => void;
  children: ReactNode;
  /** Element to restore focus to on close. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
};

export function SessionFilesDrawer({
  open,
  mode,
  onClose,
  children,
  returnFocusRef,
}: SessionFilesDrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const title = mode === "manage" ? "Manage files" : "Preview schemas";

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousActive = document.activeElement as HTMLElement | null;
    const restoreTarget = returnFocusRef?.current ?? previousActive;
    const panel = panelRef.current;
    panel?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(
        (el) =>
          !el.hasAttribute("disabled") &&
          el.getAttribute("aria-hidden") !== "true" &&
          el.tabIndex !== -1,
      );

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (active === first || active === panel) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      restoreTarget?.focus?.();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/35"
        aria-label={
          mode === "preview"
            ? "Close preview sheet"
            : "Close session files drawer"
        }
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative z-10 flex h-full w-full flex-col border-l border-[var(--color-border-subtle)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] outline-none",
          mode === "manage"
            ? "sm:w-[min(480px,100vw)]"
            : "sm:w-[min(1100px,92vw)]",
        )}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-subtle)] px-4 py-3">
          <h2
            id={titleId}
            className="text-base font-semibold text-[var(--color-text)]"
          >
            {title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="size-4" aria-hidden />
          </Button>
        </header>
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-hidden py-4",
            mode === "preview" ? "px-5" : "px-4",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
