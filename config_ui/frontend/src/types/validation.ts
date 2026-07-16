/** Client-side cascade validation issues (§6). */

export type ValidationSection =
  | "sources"
  | "joins"
  | "pre-filters"
  | "pre-join-keys"
  | "derivations"
  | "post-filters"
  | "mapping"
  | "target";

export type ValidationIssue = {
  id: string;
  blueprintId: string;
  blueprintLabel: string;
  section: ValidationSection;
  /** Stable entity id (join id, mapping id, filter node id, …). */
  entityId: string;
  message: string;
  blocking: boolean;
};

export type ValidationReport = {
  issues: ValidationIssue[];
  blockingCount: number;
};
