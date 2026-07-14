/** Viewport section order per REQUIREMENTS §3.4 layout sketch / §5.3 */

import type { Blueprint } from "@/lib/blueprints";

export const VIEWPORT_SECTION_IDS = [
  "target",
  "sources",
  "pre-filters",
  "joins",
  "derivations",
  "post-filters",
  "mapping",
] as const;

export type ViewportSectionId = (typeof VIEWPORT_SECTION_IDS)[number];

export type ViewportSectionDef = {
  id: ViewportSectionId;
  title: string;
  implementationStep: number;
};

export const VIEWPORT_SECTIONS: ViewportSectionDef[] = [
  { id: "target", title: "Target", implementationStep: 7 },
  { id: "sources", title: "Sources", implementationStep: 8 },
  { id: "pre-filters", title: "Pre-filters", implementationStep: 9 },
  { id: "joins", title: "Joins", implementationStep: 10 },
  { id: "derivations", title: "Derivations", implementationStep: 11 },
  { id: "post-filters", title: "Post-filters", implementationStep: 12 },
  { id: "mapping", title: "Mapping grid", implementationStep: 13 },
];

export type BlueprintSummary = Pick<
  Blueprint,
  "id" | "label" | "sequenceOrder"
>;
