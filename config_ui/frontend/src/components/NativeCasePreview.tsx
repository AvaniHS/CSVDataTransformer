import {
  formatNativeCaseText,
  type NativeCaseSpec,
} from "@/types/caseDerivations";

type NativeCasePreviewProps = {
  spec: NativeCaseSpec;
  /** Shown under the CASE block. */
  hint?: string;
};

/** Read-only preview of engine-native CASE (import / recipe fidelity). */
export function NativeCasePreview({
  spec,
  hint = "Preserved as structured engine CASE on export (not a string with line breaks). Typing an expression below replaces this with EXPRESSION.",
}: NativeCasePreviewProps) {
  return (
    <div
      role="status"
      className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-2"
    >
      <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
        Native CASE logic
      </p>
      <p className="overflow-x-auto whitespace-normal break-words font-mono text-xs leading-relaxed text-[var(--color-text)]">
        {formatNativeCaseText(spec)}
      </p>
      {hint ? (
        <p className="text-xs text-[var(--color-text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}
