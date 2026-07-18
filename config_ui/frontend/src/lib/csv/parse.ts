import Papa from "papaparse";

import type { ColumnSchema, CsvParseResult, InferredColumnType } from "@/types/files";

const SAMPLE_ROW_LIMIT = 5;

const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/u;

function inferColumnType(values: string[]): InferredColumnType {
  const nonEmpty = values
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  if (nonEmpty.length === 0) {
    return "string";
  }

  if (nonEmpty.every((value) => /^(true|false)$/iu.test(value))) {
    return "boolean";
  }

  if (nonEmpty.every((value) => !Number.isNaN(Number(value)))) {
    return "number";
  }

  if (nonEmpty.every((value) => ISO_DATE_PATTERN.test(value))) {
    return "date";
  }

  return "string";
}

function buildColumnSchemas(
  fieldNames: string[],
  rows: Record<string, string>[],
): ColumnSchema[] {
  return fieldNames.map((name) => ({
    name,
    inferredType: inferColumnType(rows.map((row) => row[name] ?? "")),
  }));
}

export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvParseError";
  }
}

export async function parseCsvFile(file: File): Promise<CsvParseResult> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        const fieldNames = (results.meta.fields ?? [])
          .map((field) => field.trim())
          .filter((field) => field.length > 0);

        if (fieldNames.length === 0) {
          reject(new CsvParseError(`${file.name} has no header row.`));
          return;
        }

        const rows = results.data.filter((row) =>
          Object.values(row).some((value) => String(value ?? "").trim() !== ""),
        );

        if (results.errors.length > 0) {
          const firstError = results.errors[0];
          reject(
            new CsvParseError(
              `${file.name}: ${firstError.message} (row ${firstError.row ?? "?"})`,
            ),
          );
          return;
        }

        resolve({
          columns: buildColumnSchemas(fieldNames, rows),
          rows,
        });
      },
      error: (error) => {
        reject(new CsvParseError(`${file.name}: ${error.message}`));
      },
    });
  });
}

export function sampleRows(
  rows: Record<string, string>[],
  limit = SAMPLE_ROW_LIMIT,
): Record<string, string>[] {
  return rows.slice(0, limit);
}
