import { useEffect, useMemo, useState } from "react";

import { FilterBuilder } from "@/components/filters/FilterBuilder";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { suggestSourceAlias } from "@/lib/csv/alias";
import type { ComboboxOption } from "@/lib/combobox";
import { qualifiedColumnOptions } from "@/lib/filters/options";
import {
  columnOptionsForScopes,
  resolveSourceFile,
  upstreamScopesForJoin,
  usedAliasesInBlueprint,
} from "@/lib/joins/scope";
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

type JoinModalProps = {
  open: boolean;
  blueprint: Blueprint;
  sourceFiles: UploadedSourceFile[];
  join: BlueprintJoin | null;
  joinIndex: number;
  onClose: () => void;
  onSave: (join: BlueprintJoin, joinIndex: number) => void;
};

export function JoinModal({
  open,
  blueprint,
  sourceFiles,
  join,
  joinIndex,
  onClose,
  onSave,
}: JoinModalProps) {
  const [draft, setDraft] = useState<BlueprintJoin>(() => createBlueprintJoin());

  useEffect(() => {
    if (open) {
      setDraft(
        join
          ? {
              ...join,
              conditions: cloneFilterNodes(join.conditions) as BlueprintJoin["conditions"],
            }
          : createBlueprintJoin(),
      );
    }
  }, [join, open]);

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

  const upstreamScopes = useMemo(
    () => upstreamScopesForJoin(blueprint, joinIndex),
    [blueprint, joinIndex],
  );

  const joinFile = useMemo(
    () => resolveSourceFile(sourceFiles, draft.sourceFileId),
    [draft.sourceFileId, sourceFiles],
  );

  const leftColumnOptions = useMemo(
    () => columnOptionsForScopes(upstreamScopes, sourceFiles),
    [sourceFiles, upstreamScopes],
  );

  const rightColumnOptions = useMemo(() => {
    if (!joinFile || !draft.alias.trim()) {
      return [];
    }
    return qualifiedColumnOptions(draft.alias.trim(), joinFile.columns);
  }, [draft.alias, joinFile]);

  const canSave =
    draft.sourceFileId.length > 0 &&
    draft.alias.trim().length > 0 &&
    leftColumnOptions.length > 0 &&
    rightColumnOptions.length > 0;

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

        <section className="space-y-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Join ON
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Left operands use upstream tables (root + prior joins). Right
              operands use the joined table only, or a literal.
            </p>
          </div>

          <FilterBuilder
            filters={draft.conditions}
            onChange={(conditions) =>
              setDraft((current) => ({
                ...current,
                conditions: asJoinConditions(conditions),
              }))
            }
            allowExpressions={false}
            leftColumnOptions={leftColumnOptions}
            rightColumnOptions={rightColumnOptions}
            leftLabel="Left (upstream)"
            rightLabel="Right (joined / literal)"
            emptyMessage="Add a predicate or group for the join key."
          />
        </section>

        <div className="flex justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!canSave}
            onClick={() => onSave(draft, joinIndex)}
          >
            Save join
          </Button>
        </div>
      </div>
    </Modal>
  );
}
