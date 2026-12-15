import type {
  DataQualityFlagRow,
  DataQualitySeverity,
  DataQualityStatus,
} from "../../types/dashboardReport.types";

/**
 * Flags arrive in full on GET /api/v1/dashboard/aircraft-fuel-report
 * (`data_quality_flags`). Severity, category, and status are derived from
 * the flag code. Search and these filters run on that array, before the
 * page slice. There is no separate paginated flags endpoint.
 */
export const DATA_QUALITY_FLAG_PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_DATA_QUALITY_FLAG_PAGE_SIZE = 10;
export const DATA_QUALITY_SEARCH_DEBOUNCE_MS = 400;

export type DataQualityFlagPageSize =
  (typeof DATA_QUALITY_FLAG_PAGE_SIZES)[number];

export type DataQualityFlagQuery = {
  search?: string;
  aircraft?: string;
  severity?: "" | DataQualitySeverity;
  category?: string;
  status?: "" | DataQualityStatus;
};

export type DataQualityFlagPage = {
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  startRecord: number;
  endRecord: number;
  results: DataQualityFlagRow[];
};

export function normalizeDataQualityFlagPageSize(
  value: unknown
): DataQualityFlagPageSize {
  const n = Math.trunc(Number(value));
  if ((DATA_QUALITY_FLAG_PAGE_SIZES as readonly number[]).includes(n)) {
    return n as DataQualityFlagPageSize;
  }
  if (!Number.isFinite(n) || n <= 10) return 10;
  if (n <= 25) return 25;
  if (n <= 50) return 50;
  return 100;
}

/** Trim, collapse whitespace, and lowercase. Empty input yields no tokens. */
export function dataQualitySearchTokens(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

function text(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function dataQualityFlagHaystack(row: DataQualityFlagRow): string {
  return [
    row.aircraftTail,
    row.sequenceNo,
    row.category,
    row.description,
    row.message,
    row.invalidValue,
    row.severity,
    row.status,
    row.dateDetected,
    row.originDate,
    row.code,
  ]
    .map((part) => text(part))
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Every token must match somewhere. Matching is partial and case-insensitive. */
export function flagMatchesSearch(
  row: DataQualityFlagRow,
  rawQuery: string | null | undefined
): boolean {
  const tokens = dataQualitySearchTokens(rawQuery);
  if (tokens.length === 0) return true;
  const haystack = dataQualityFlagHaystack(row);
  return tokens.every((token) => haystack.includes(token));
}

function compareSequence(
  left: string | null | undefined,
  right: string | null | undefined
): number {
  const a = text(left);
  const b = text(right);
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** Stable order: tail, date, sequence, code, id. Keeps pages from reshuffling. */
export function compareDataQualityFlags(
  a: DataQualityFlagRow,
  b: DataQualityFlagRow
): number {
  const tail = text(a.aircraftTail).localeCompare(text(b.aircraftTail), undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (tail !== 0) return tail;
  const date = text(a.originDate || a.dateDetected).localeCompare(
    text(b.originDate || b.dateDetected)
  );
  if (date !== 0) return date;
  const sequence = compareSequence(a.sequenceNo, b.sequenceNo);
  if (sequence !== 0) return sequence;
  const code = text(a.code).localeCompare(text(b.code));
  if (code !== 0) return code;
  return a.id.localeCompare(b.id);
}

export function filterDataQualityFlags(
  rows: DataQualityFlagRow[],
  query: DataQualityFlagQuery
): DataQualityFlagRow[] {
  const aircraft = text(query.aircraft).toLowerCase();
  const category = text(query.category);
  const severity = query.severity ?? "";
  const status = query.status ?? "";
  const search = query.search ?? "";

  const matched = rows.filter((row) => {
    if (aircraft && text(row.aircraftTail).toLowerCase() !== aircraft) {
      return false;
    }
    if (severity && row.severity !== severity) return false;
    if (category && row.category !== category) return false;
    if (status && row.status !== status) return false;
    return flagMatchesSearch(row, search);
  });

  return matched.slice().sort(compareDataQualityFlags);
}

function positivePageSize(pageSize: number): number {
  const n = Math.trunc(Number(pageSize));
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DATA_QUALITY_FLAG_PAGE_SIZE;
}

export function dataQualityFlagPageCount(
  totalRecords: number,
  pageSize: number
): number {
  if (totalRecords <= 0) return 1;
  return Math.ceil(totalRecords / positivePageSize(pageSize));
}

export function clampDataQualityFlagPage(
  page: number,
  totalRecords: number,
  pageSize: number
): number {
  const totalPages = dataQualityFlagPageCount(totalRecords, pageSize);
  const n = Math.trunc(Number(page));
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > totalPages) return totalPages;
  return n;
}

export function paginateDataQualityFlags(
  rows: DataQualityFlagRow[],
  page: number,
  pageSize: number
): DataQualityFlagPage {
  const size = positivePageSize(pageSize);
  const totalRecords = rows.length;
  const totalPages = dataQualityFlagPageCount(totalRecords, size);
  const current = clampDataQualityFlagPage(page, totalRecords, size);
  const startIndex = totalRecords === 0 ? 0 : (current - 1) * size;
  const results = rows.slice(startIndex, startIndex + size);
  const startRecord = totalRecords === 0 ? 0 : startIndex + 1;
  const endRecord =
    totalRecords === 0 ? 0 : Math.min(current * size, totalRecords);
  return {
    page: current,
    pageSize: size,
    totalRecords,
    totalPages,
    startRecord,
    endRecord,
    results,
  };
}
