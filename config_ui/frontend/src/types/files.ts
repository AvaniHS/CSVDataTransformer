/** Session-level uploaded file models — Column Schema Cache (§5.2). */

export const LOCAL_FILE_CONNECTION_REF = "local_file_system" as const;
export const LOCAL_FILE_CONNECTION_LABEL = "Local File Directory";
export const LOCAL_FILE_CONNECTION_TYPE = "LOCAL_FILE_DIRECTORY" as const;

export type InferredColumnType = "string" | "number" | "boolean" | "date";

export type ColumnSchema = {
  name: string;
  inferredType: InferredColumnType;
};

export type UploadedSourceFile = {
  id: string;
  fileName: string;
  alias: string;
  connectionRef: typeof LOCAL_FILE_CONNECTION_REF;
  columns: ColumnSchema[];
  sampleRows: Record<string, string>[];
};

export type UploadedTargetFile = {
  id: string;
  fileName: string;
  connectionRef: typeof LOCAL_FILE_CONNECTION_REF;
  columns: ColumnSchema[];
  /** Number of data rows removed from the uploaded target template. */
  dataRowsStripped: number;
};

export type CsvParseResult = {
  columns: ColumnSchema[];
  rows: Record<string, string>[];
};
