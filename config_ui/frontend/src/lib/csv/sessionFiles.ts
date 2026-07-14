import { suggestSourceAlias } from "@/lib/csv/alias";
import { parseCsvFile, sampleRows } from "@/lib/csv/parse";
import {
  LOCAL_FILE_CONNECTION_REF,
  type UploadedSourceFile,
  type UploadedTargetFile,
} from "@/types/files";

function isCsvFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".csv");
}

export async function buildUploadedSourceFile(
  file: File,
  existingAliases: ReadonlySet<string>,
): Promise<UploadedSourceFile> {
  if (!isCsvFile(file)) {
    throw new Error(`${file.name} is not a CSV file.`);
  }

  const parsed = await parseCsvFile(file);

  return {
    id: crypto.randomUUID(),
    fileName: file.name,
    alias: suggestSourceAlias(file.name, existingAliases),
    connectionRef: LOCAL_FILE_CONNECTION_REF,
    columns: parsed.columns,
    sampleRows: sampleRows(parsed.rows),
  };
}

export async function buildUploadedTargetFile(
  file: File,
): Promise<UploadedTargetFile> {
  if (!isCsvFile(file)) {
    throw new Error(`${file.name} is not a CSV file.`);
  }

  const parsed = await parseCsvFile(file);

  return {
    id: crypto.randomUUID(),
    fileName: file.name,
    connectionRef: LOCAL_FILE_CONNECTION_REF,
    columns: parsed.columns,
    dataRowsStripped: parsed.rows.length,
  };
}

export function fileNamesInUse(
  sourceFiles: UploadedSourceFile[],
  targetFiles: UploadedTargetFile[],
): Set<string> {
  return new Set([
    ...sourceFiles.map((file) => file.fileName.toLowerCase()),
    ...targetFiles.map((file) => file.fileName.toLowerCase()),
  ]);
}

export function sourceAliasesInUse(
  sourceFiles: UploadedSourceFile[],
): Set<string> {
  return new Set(sourceFiles.map((file) => file.alias));
}
