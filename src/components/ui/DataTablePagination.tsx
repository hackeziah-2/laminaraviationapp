import * as React from "react";
import {
  API_PAGE_SIZE_OPTIONS,
  DEFAULT_API_PAGE_SIZE,
  resolveApiPageSize,
} from "../../constants/pagination";
import { cn } from "./utils";

export const PAGE_SIZE_OPTIONS = [...API_PAGE_SIZE_OPTIONS];

const PAGE_SIZE_SELECT_CHEVRON = `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23666' d='M10.293 3.293L6 7.586 1.707 3.293A1 1 0 00.293 4.707l5 5a1 1 0 001.414 0l5-5a1 1 0 10-1.414-1.414z'/%3E%3C/svg%3E")`;

/** Wide enough for 50 / 100 / 500 plus the chevron; never shrink in the footer. */
const pageSizeSelectClass =
  "h-9 w-[6.25rem] min-w-[6.25rem] max-w-[6.25rem] shrink-0 cursor-pointer appearance-none rounded border border-gray-300 bg-white bg-[length:12px] bg-[right_0.65rem_center] bg-no-repeat py-1.5 pl-2.5 pr-8 text-left text-sm font-normal leading-normal tabular-nums text-gray-900 focus:border-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-400 disabled:cursor-not-allowed disabled:opacity-40";

/** Page indices with ellipsis for gaps (e.g. 1 … 5 6 7 … 20). */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingDelta = 1
): Array<number | "ellipsis"> {
  if (totalPages <= 0) return [];
  const delta = Math.max(0, siblingDelta);
  const range: number[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= currentPage - delta && i <= currentPage + delta)
    ) {
      range.push(i);
    }
  }
  const out: Array<number | "ellipsis"> = [];
  let prev: number | undefined;
  for (const i of range) {
    if (prev !== undefined) {
      if (i - prev === 2) {
        out.push(prev + 1);
      } else if (i - prev > 2) {
        out.push("ellipsis");
      }
    }
    out.push(i);
    prev = i;
  }
  return out;
}

export type PageSizeSelectProps = {
  id?: string;
  value: number;
  options: number[];
  onChange: (size: number) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
  /**
   * API list tables snap to 50 / 100 / 500.
   * In-memory tables pass false and use `options` as given.
   */
  enforceApiPageSizes?: boolean;
};

/** Compact bordered dropdown labeled “Rows per page:”. */
export function PageSizeSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  label = "Rows per page",
  className,
  enforceApiPageSizes = true,
}: PageSizeSelectProps) {
  const labelBase = label.replace(/:\s*$/, "").trim();
  const customChoices = options.filter(
    (n) => Number.isFinite(n) && Math.trunc(n) > 0
  );
  const choices = enforceApiPageSizes
    ? [...PAGE_SIZE_OPTIONS]
    : customChoices.length > 0
      ? customChoices.map((n) => Math.trunc(n))
      : [DEFAULT_API_PAGE_SIZE];
  const numeric = Math.trunc(Number(value));
  const selected = enforceApiPageSizes
    ? resolveApiPageSize(value)
    : choices.includes(numeric)
      ? numeric
      : choices[0];

  return (
    <div className={cn("inline-flex shrink-0 items-center gap-2", className)}>
      <label
        htmlFor={id}
        className="whitespace-nowrap text-sm font-normal text-gray-900"
      >
        {labelBase}:
      </label>
      <select
        id={id}
        value={String(selected)}
        onChange={(e) => {
          const next = Math.trunc(Number(e.target.value));
          onChange(enforceApiPageSizes ? resolveApiPageSize(next) : next);
        }}
        disabled={disabled}
        className={pageSizeSelectClass}
        style={{
          backgroundImage: PAGE_SIZE_SELECT_CHEVRON,
          appearance: "none",
          WebkitAppearance: "none",
        }}
        aria-label={`${labelBase}, current value ${selected}`}
      >
        {choices.map((n) => (
          <option key={n} value={String(n)}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );
}

export type DataTablePaginationProps = {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  totalLabel?: string;
  itemsPerPage?: number;
  onItemsPerPageChange?: (size: number) => void;
  pageSizeOptions?: number[];
  /**
   * When true (default), page size snaps to 50 / 100 / 500 for API lists.
   * Set false to keep `pageSizeOptions` and `itemsPerPage` exactly, so an
   * in-memory table can offer 10 / 25 / 50 / 100 without a false page count.
   */
  enforceApiPageSizes?: boolean;
  /** Shown as “{label}:” before the page-size select (no trailing colon in prop). */
  rowsPerPageLabel?: string;
  /**
   * Rows actually rendered for this page. The range ends at this count
   * instead of assuming the page is full.
   */
  pageItemCount?: number;
  disabled?: boolean;
  showRangeText?: boolean;
  siblingDelta?: number;
  className?: string;
};

function nearestPageSize(value: number, choices: number[]): number {
  if (choices.length === 0) {
    return Math.max(1, Math.trunc(value) || DEFAULT_API_PAGE_SIZE);
  }
  return choices.reduce((best, option) =>
    Math.abs(option - value) < Math.abs(best - value) ? option : best
  );
}

const prevNextBtn =
  "px-3 py-1.5 text-gray-700 hover:bg-gray-100 rounded disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm";

const pageBtnBase =
  "min-w-[2rem] px-3 py-1.5 rounded transition-colors text-sm";

export function DataTablePagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems = 0,
  totalLabel = "entries",
  itemsPerPage: itemsPerPageProp,
  onItemsPerPageChange,
  pageSizeOptions,
  enforceApiPageSizes = true,
  rowsPerPageLabel = "Rows per page",
  disabled = false,
  showRangeText = true,
  siblingDelta = 1,
  className,
  pageItemCount,
}: DataTablePaginationProps) {
  const pageSizeId = React.useId();
  const hasItemsPerPage =
    itemsPerPageProp != null && onItemsPerPageChange != null;
  const customChoicesKey = (pageSizeOptions ?? []).join(",");
  const customChoices = React.useMemo(
    () =>
      customChoicesKey
        .split(",")
        .map((part) => Math.trunc(Number(part)))
        .filter((n) => Number.isFinite(n) && n > 0),
    [customChoicesKey]
  );
  const exactPageSize = Math.max(
    1,
    Math.trunc(Number(itemsPerPageProp)) ||
      (enforceApiPageSizes
        ? DEFAULT_API_PAGE_SIZE
        : customChoices[0] ?? DEFAULT_API_PAGE_SIZE)
  );
  /** Selectable API sizes stay on 50 / 100 / 500. Custom sizes are used as given. */
  const itemsPerPage = hasItemsPerPage
    ? enforceApiPageSizes
      ? resolveApiPageSize(itemsPerPageProp ?? DEFAULT_API_PAGE_SIZE)
      : customChoices.includes(exactPageSize)
        ? exactPageSize
        : nearestPageSize(exactPageSize, customChoices)
    : exactPageSize;

  React.useEffect(() => {
    if (!hasItemsPerPage || itemsPerPageProp == null) return;
    if (!enforceApiPageSizes && customChoices.length === 0) return;
    if (itemsPerPageProp !== itemsPerPage) {
      onItemsPerPageChange(itemsPerPage);
    }
  }, [
    customChoices,
    enforceApiPageSizes,
    hasItemsPerPage,
    itemsPerPage,
    itemsPerPageProp,
    onItemsPerPageChange,
  ]);

  const pageCount = Number.isFinite(pageItemCount)
    ? Math.max(0, Math.trunc(pageItemCount as number))
    : null;
  const startItem =
    totalItems === 0 || pageCount === 0
      ? 0
      : (currentPage - 1) * itemsPerPage + 1;
  const endItem =
    pageCount == null
      ? Math.min(currentPage * itemsPerPage, totalItems)
      : pageCount === 0
        ? 0
        : Math.min(startItem + pageCount - 1, totalItems);

  const pageItems = React.useMemo(
    () => getPaginationItems(currentPage, totalPages, siblingDelta),
    [currentPage, totalPages, siblingDelta]
  );

  const canPrev = !disabled && currentPage > 1;
  const canNext = !disabled && totalPages > 0 && currentPage < totalPages;

  const showRange = showRangeText && totalItems >= 0;

  return (
    <div
      className={cn(
        "flex w-full flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-gray-200 bg-white px-5 py-4",
        className
      )}
    >
      <div className="flex max-w-full flex-wrap items-center justify-end gap-3 sm:gap-4">
        {showRange ? (
          <p className="text-sm text-gray-700">
            <span>Showing </span>
            <span className="tabular-nums font-medium text-gray-900">
              {startItem}–{endItem}
            </span>
            <span> of </span>
            <span className="tabular-nums font-medium text-gray-900">
              {totalItems}
            </span>
            <span> {totalLabel}</span>
          </p>
        ) : null}

        {showRange && (hasItemsPerPage || totalPages > 0) ? (
          <span
            className="hidden h-5 w-px shrink-0 bg-gray-200 sm:block"
            aria-hidden
          />
        ) : null}

        {hasItemsPerPage ? (
          <PageSizeSelect
              id={pageSizeId}
              value={itemsPerPage}
              options={enforceApiPageSizes ? PAGE_SIZE_OPTIONS : customChoices}
              enforceApiPageSizes={enforceApiPageSizes}
              onChange={(size) => {
                const next = enforceApiPageSizes
                  ? resolveApiPageSize(size)
                  : size;
                onItemsPerPageChange!(next);
                onPageChange(1);
              }}
              disabled={disabled}
              label={rowsPerPageLabel}
            />
        ) : null}

        {hasItemsPerPage && totalPages > 0 ? (
          <span
            className="hidden h-5 w-px shrink-0 bg-gray-200 sm:block"
            aria-hidden
          />
        ) : null}

        {totalPages > 0 ? (
          <nav
              className="flex max-w-full items-center gap-1 overflow-x-auto"
              aria-label="Pagination"
            >
              <button
                type="button"
                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                disabled={!canPrev}
                className={prevNextBtn}
              >
                Previous
              </button>

              {pageItems.map((item, idx) =>
                item === "ellipsis" ? (
                  <span
                    key={`e-${idx}`}
                    className="min-w-[2rem] px-1 text-center text-sm text-gray-400 select-none"
                    aria-hidden
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onPageChange(item)}
                    disabled={disabled}
                    aria-current={currentPage === item ? "page" : undefined}
                    className={cn(
                      pageBtnBase,
                      currentPage === item
                        ? "bg-blue-600 text-white"
                        : "text-gray-700 hover:bg-gray-100"
                    )}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() =>
                  onPageChange(Math.min(totalPages, currentPage + 1))
                }
                disabled={!canNext}
                className={prevNextBtn}
              >
                Next
              </button>
            </nav>
        ) : null}
      </div>
    </div>
  );
}
