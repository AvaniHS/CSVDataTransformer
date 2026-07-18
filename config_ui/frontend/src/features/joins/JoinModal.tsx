import { useEffect, useMemo, useState } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JoinKeyPairsEditor } from "@/features/joins/JoinKeyPairsEditor";
import { JoinOnSummary } from "@/features/joins/JoinOnSummary";
import { suggestSourceAlias } from "@/lib/csv/alias";
import type { ComboboxOption } from "@/lib/combobox";
import { qualifiedColumnOptions } from "@/lib/filters/options";
import {
  buildRecipeConditions,
  createJoinKeyPair,
  detectJoinOnMode,
  extractKeyPairs,
  hasMergeKey,
  JOIN_ON_RECIPES,
  keyPairsToConditions,
  MERGE_KEY_REQUIRED_MESSAGE,
  PRE_JOIN_KEYS_CASE_GUIDANCE,
  type JoinKeyPair,
  type JoinOnMode,
  type JoinOnRecipeId,
} from "@/lib/joins/conditions";
import {
  resolveSourceFile,
  usedAliasesInBlueprint,
} from "@/lib/joins/scope";
import {
  findUnavailablePreJoinKeyRefs,
  joinLeftOperandOptions,
  joinLeftRefsAreValid,
  joinOnOperandOptions,
} from "@/lib/preJoinKeys/joinOperands";
import type { Blueprint } from "@/lib/blueprints";
import type { UploadedSourceFile } from "@/types/files";
import {
  asJoinConditions,
  createBlueprintJoin,
  JOIN_TYPE_OPTIONS,
  type BlueprintJoin,
  type JoinType,
} from "@/types/joins";
import { cloneFilterNodes } from "@/types/filters";
import { cn } from "@/lib/utils";

type JoinModalProps = {
  open: boolean;
  blueprint: Blueprint;
  sourceFiles: UploadedSourceFile[];
  join: BlueprintJoin | null;
  joinIndex: number;
  onClose: () => void;
  onSave: (join: BlueprintJoin, joinIndex: number) => void;
  /** Navigate to Pre-join keys and open the null/zero CASE recipe (step 50). */
  onRequestPreJoinKeyRecipe?: () => void;
};

const JOIN_ON_MODES: { id: JoinOnMode; label: string }[] = [
  { id: "match_columns", label: "Match columns" },
  { id: "compound", label: "Compound rules" },
];

function defaultKeyPairs(
  leftColumnOptions: ComboboxOption[],
  rightColumnOptions: ComboboxOption[],
): JoinKeyPair[] {
  return [
    createJoinKeyPair(
      leftColumnOptions[0]?.value ?? "",
      rightColumnOptions[0]?.value ?? "",
    ),
  ];
}

export function JoinModal({
  open,
  blueprint,
  sourceFiles,
  join,
  joinIndex,
  onClose,
  onSave,
  onRequestPreJoinKeyRecipe,
}: JoinModalProps) {
  const [draft, setDraft] = useState<BlueprintJoin>(() => createBlueprintJoin());
  const [mode, setMode] = useState<JoinOnMode>("match_columns");
  const [keyPairs, setKeyPairs] = useState<JoinKeyPair[]>([]);

  const joinTypeOptions = useMemo<ComboboxOption[]>(
    () => JOIN_TYPE_OPTIONS.map((option) => ({ ...option })),
    [],
  );

  const secondaryFileOptions = useMemo<ComboboxOption[]>(() => {
    const rootId = blueprint.sources.rootSourceFileId;
    const usedInOtherJoins = new Set(
      blueprint.joins
        .filter((entry) => entry.id !== draft.id)
        .map((entry) => entry.sourceFileId),
    );

    return sourceFiles
      .filter((file) => file.id !== rootId && !usedInOtherJoins.has(file.id))
      .map((file) => ({
        value: file.id,
        label: file.fileName,
        keywords: file.alias,
      }));
  }, [blueprint.joins, blueprint.sources.rootSourceFileId, draft.id, sourceFiles]);

  const joinFile = useMemo(
    () => resolveSourceFile(sourceFiles, draft.sourceFileId),
    [draft.sourceFileId, sourceFiles],
  );

  const leftColumnOptions = useMemo(
    () => joinLeftOperandOptions(blueprint, sourceFiles, joinIndex),
    [blueprint, joinIndex, sourceFiles],
  );

  const rightColumnOptions = useMemo(() => {
    if (!joinFile || !draft.alias.trim()) {
      return [];
    }
    return qualifiedColumnOptions(draft.alias.trim(), joinFile.columns);
  }, [draft.alias, joinFile]);

  const compoundColumnOptions = useMemo(
    () =>
      joinOnOperandOptions(blueprint, sourceFiles, joinIndex, {
        alias: draft.alias,
        sourceFileId: draft.sourceFileId,
      }),
    [blueprint, draft.alias, draft.sourceFileId, joinIndex, sourceFiles],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    const nextDraft = join
      ? {
          ...join,
          conditions: cloneFilterNodes(join.conditions) as BlueprintJoin["conditions"],
        }
      : createBlueprintJoin();

    setDraft(nextDraft);
    setMode(detectJoinOnMode(nextDraft.conditions));

    const parsedPairs = extractKeyPairs(nextDraft.conditions);
    setKeyPairs(
      parsedPairs ??
        (nextDraft.conditions.length === 0
          ? defaultKeyPairs(leftColumnOptions, rightColumnOptions)
          : []),
    );
  }, [join, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setKeyPairs((current) => {
      if (current.length === 0) {
        return defaultKeyPairs(leftColumnOptions, rightColumnOptions);
      }

      if (
        current.length === 1 &&
        !current[0]?.left &&
        !current[0]?.right &&
        (leftColumnOptions[0] || rightColumnOptions[0])
      ) {
        return defaultKeyPairs(leftColumnOptions, rightColumnOptions);
      }

      return current;
    });
  }, [open, leftColumnOptions, rightColumnOptions]);

  const previewConditions = useMemo(() => {
    if (mode === "match_columns") {
      return keyPairsToConditions(keyPairs);
    }
    return draft.conditions;
  }, [draft.conditions, keyPairs, mode]);

  const mergeKeyReady = hasMergeKey(previewConditions);
  const allowedOnColumns = useMemo(
    () => new Set(compoundColumnOptions.map((option) => option.value)),
    [compoundColumnOptions],
  );
  const leftRefsValid = joinLeftRefsAreValid(previewConditions, allowedOnColumns);
  const unavailablePreJoinRefs = useMemo(
    () =>
      findUnavailablePreJoinKeyRefs(blueprint, joinIndex, previewConditions),
    [blueprint, joinIndex, previewConditions],
  );

  const keyPairsReady =
    mode !== "match_columns" ||
    keyPairs.some((pair) => pair.left.trim() && pair.right.trim());

  const canSave =
    draft.sourceFileId.length > 0 &&
    draft.alias.trim().length > 0 &&
    leftColumnOptions.length > 0 &&
    rightColumnOptions.length > 0 &&
    previewConditions.length > 0 &&
    mergeKeyReady &&
    leftRefsValid &&
    keyPairsReady;

  const handleFileChange = (sourceFileId: string) => {
    const file = resolveSourceFile(sourceFiles, sourceFileId);
    if (!file) {
      return;
    }

    const aliases = usedAliasesInBlueprint(blueprint);
    if (draft.alias.trim()) {
      aliases.delete(draft.alias.trim());
    }

    setDraft((current) => ({
      ...current,
      sourceFileId,
      alias: suggestSourceAlias(file.fileName, aliases),
    }));
  };

  const applyMode = (nextMode: JoinOnMode) => {
    if (nextMode === mode) {
      return;
    }

    if (mode === "compound" && nextMode === "match_columns") {
      const pairs = extractKeyPairs(draft.conditions);
      if (!pairs) {
        const confirmed = window.confirm(
          "Compound rules cannot be shown as key pairs. Switch anyway and replace ON with a fresh key-pair list?",
        );
        if (!confirmed) {
          return;
        }
        setKeyPairs(defaultKeyPairs(leftColumnOptions, rightColumnOptions));
      } else {
        setKeyPairs(pairs);
      }
    }

    if (nextMode === "compound" && mode === "match_columns") {
      setDraft((current) => ({
        ...current,
        conditions: keyPairsToConditions(keyPairs),
      }));
    }

    setMode(nextMode);
  };

  const applyRecipe = (recipeId: JoinOnRecipeId) => {
    const leftValues = leftColumnOptions.map((option) => option.value);
    const rightValues = rightColumnOptions.map((option) => option.value);
    const built = buildRecipeConditions(recipeId, leftValues, rightValues);

    if (built === "open_pre_join_keys") {
      onRequestPreJoinKeyRecipe?.();
      return;
    }

    if (recipeId === "single_key" || recipeId === "two_key_and") {
      const pairs = extractKeyPairs(built);
      if (pairs) {
        setKeyPairs(pairs);
        setMode("match_columns");
        return;
      }
    }

    setDraft((current) => ({ ...current, conditions: built }));
    setMode("compound");
  };

  const handleSave = () => {
    const conditions =
      mode === "match_columns"
        ? keyPairsToConditions(keyPairs)
        : draft.conditions;

    onSave({ ...draft, conditions }, joinIndex);
  };

  return (
    <Modal
      open={open}
      title={join ? "Edit join" : "Add join"}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              Join type
            </span>
            <SearchableCombobox
              options={joinTypeOptions}
              value={draft.joinType}
              onValueChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  joinType: value as JoinType,
                }))
              }
              placeholder="Join type"
              emptyMessage="No types"
              aria-label="Join type"
            />
          </label>

          <label className="grid gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-muted)]">
              Secondary file
            </span>
            <SearchableCombobox
              options={secondaryFileOptions}
              value={draft.sourceFileId || null}
              onValueChange={handleFileChange}
              placeholder="Select source CSV…"
              emptyMessage="No available files"
              aria-label="Secondary source file"
            />
          </label>
        </div>

        <label className="grid max-w-xs gap-1 text-xs">
          <span className="font-medium text-[var(--color-text-muted)]">Alias</span>
          <Input
            value={draft.alias}
            onChange={(event) =>
              setDraft((current) => ({ ...current, alias: event.target.value }))
            }
            placeholder="dept"
            aria-label="Join alias"
            autoComplete="off"
          />
        </label>

        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Join ON
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              <strong className="font-medium text-[var(--color-text)]">
                Match columns
              </strong>{" "}
              uses upstream / Pre-join keys on the left and the joined table on
              the right.{" "}
              <strong className="font-medium text-[var(--color-text)]">
                Compound rules
              </strong>{" "}
              may reference either side on left or right (sample-compatible),
              and still need ≥1 merge-safe key pair.
            </p>
            <p className="mt-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs text-[var(--color-text-muted)]">
              {PRE_JOIN_KEYS_CASE_GUIDANCE}{" "}
              {onRequestPreJoinKeyRecipe ? (
                <button
                  type="button"
                  className="font-medium text-[var(--color-accent)] underline-offset-2 hover:underline"
                  onClick={() => onRequestPreJoinKeyRecipe()}
                >
                  Open null/zero recipe
                </button>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {JOIN_ON_MODES.map((entry) => (
              <Button
                key={entry.id}
                type="button"
                size="sm"
                variant={mode === entry.id ? "default" : "secondary"}
                className={cn(mode !== entry.id && "font-normal")}
                onClick={() => applyMode(entry.id)}
              >
                {entry.label}
              </Button>
            ))}
          </div>

          {mode === "compound" ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">
                Recipes
              </p>
              <div className="flex flex-wrap gap-2">
                {JOIN_ON_RECIPES.map((recipe) => (
                  <Button
                    key={recipe.id}
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => applyRecipe(recipe.id)}
                    title={recipe.description}
                  >
                    {recipe.label}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {mode === "match_columns" ? (
            <JoinKeyPairsEditor
              pairs={keyPairs}
              onChange={setKeyPairs}
              leftColumnOptions={leftColumnOptions}
              rightColumnOptions={rightColumnOptions}
            />
          ) : null}

          {mode === "compound" ? (
            <FilterBuilder
              filters={draft.conditions}
              onChange={(conditions) =>
                setDraft((current) => ({
                  ...current,
                  conditions: asJoinConditions(conditions),
                }))
              }
              allowExpressions={false}
              leftColumnOptions={compoundColumnOptions}
              rightColumnOptions={compoundColumnOptions}
              leftLabel="Left (upstream / joined)"
              rightLabel="Right (column / literal)"
              emptyMessage="Add a predicate or group for the join key."
            />
          ) : null}

          <JoinOnSummary conditions={previewConditions} />

          {!mergeKeyReady && previewConditions.length > 0 ? (
            <p className="text-xs text-[var(--color-error)]">
              {MERGE_KEY_REQUIRED_MESSAGE}
            </p>
          ) : null}

          {unavailablePreJoinRefs.length > 0 ? (
            <p className="text-xs text-[var(--color-error)]">
              Pre-join key not available for this join (define it earlier, or
              fix the name): {unavailablePreJoinRefs.join(", ")}
            </p>
          ) : null}

          {!leftRefsValid &&
          previewConditions.length > 0 &&
          unavailablePreJoinRefs.length === 0 ? (
            <p className="text-xs text-[var(--color-error)]">
              Join ON references a column that is not in upstream scope, the
              joined table, or Pre-join keys.
            </p>
          ) : null}
        </section>

        <div className="flex justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!canSave} onClick={handleSave}>
            Save join
          </Button>
        </div>
      </div>
    </Modal>
  );
}
