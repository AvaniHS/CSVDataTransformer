/** Viewport section order per REQUIREMENTS §3.4 layout sketch / §5.3 */

import type { Blueprint } from "@/lib/blueprints";

export const VIEWPORT_SECTION_IDS = [
  "target",
  "sources",
  "pre-filters",
  "pre-join-keys",
  "joins",
  "derivations",
  "mapping",
  "post-filters",
] as const;

export type ViewportSectionId = (typeof VIEWPORT_SECTION_IDS)[number];

export type ViewportSectionDef = {
  id: ViewportSectionId;
  title: string;
  implementationStep: number;
};

/** Navigator order (step 40 / step 46): Pre-join keys before Joins. */
export const VIEWPORT_SECTIONS: ViewportSectionDef[] = [
  { id: "target", title: "Target", implementationStep: 7 },
  { id: "sources", title: "Sources", implementationStep: 8 },
  { id: "pre-filters", title: "Pre-filters", implementationStep: 9 },
  { id: "pre-join-keys", title: "Pre-join keys", implementationStep: 46 },
  { id: "joins", title: "Joins", implementationStep: 10 },
  { id: "derivations", title: "Derivations", implementationStep: 11 },
  { id: "mapping", title: "Mapping", implementationStep: 13 },
  { id: "post-filters", title: "Post-filters", implementationStep: 12 },
];

export type BlueprintSummary = Pick<
  Blueprint,
  "id" | "label" | "sequenceOrder"
>;
