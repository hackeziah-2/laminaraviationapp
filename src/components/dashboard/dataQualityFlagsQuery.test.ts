import { describe, expect, it } from "vitest";
import { enrichDataQualityFlag } from "../../types/dashboardReport.types";
import type { DataQualityFlagRow } from "../../types/dashboardReport.types";
import {
  clampDataQualityFlagPage,
  dataQualitySearchTokens,
  filterDataQualityFlags,
  normalizeDataQualityFlagPageSize,
  paginateDataQualityFlags,
} from "./dataQualityFlagsQuery";

function row(
  partial: Partial<DataQualityFlagRow> & Pick<DataQualityFlagRow, "id">
): DataQualityFlagRow {
  return {
    code: "missing_fuel_fields",
    message: "one or more fuel tank quantities are missing",
    sequenceNo: "100",
    aircraftTail: "RP-C100",
    originDate: "2026-01-02",
    category: "Fuel Fields",
    description: "one or more fuel tank quantities are missing",
    invalidValue: "—",
    severity: "Warning",
    status: "Open",
    dateDetected: "2026-01-02",
    ...partial,
  };
}

const sample: DataQualityFlagRow[] = [
  row({
    id: "a",
    aircraftTail: "RP-C200",
    sequenceNo: "20",
    description: "oil prior or after on-blocks is missing",
    message: "oil prior or after on-blocks is missing",
    category: "Oil Fields",
    severity: "Warning",
    code: "missing_oil_fields",
    originDate: "2026-02-01",
    dateDetected: "2026-02-01",
  }),
  row({
    id: "b",
    aircraftTail: "RP-C100",
    sequenceNo: "10",
    description: "fuel_consumed=-3 (AFTER ON-BLKS exceeds PRIOR DEP.)",
    message: "fuel_consumed=-3 (AFTER ON-BLKS exceeds PRIOR DEP.)",
    category: "Fuel Consumed",
    severity: "Critical",
    code: "negative_fuel_consumed",
    invalidValue: "-3",
    originDate: "2026-01-05",
    dateDetected: "2026-01-05",
  }),
  row({
    id: "c",
    aircraftTail: "RP-C100",
    sequenceNo: "11",
    description: "PRIOR DEP. (40) does not roughly match AFTER ON-BLKS + uplift (32)",
    category: "Fuel Chain",
    severity: "Warning",
    code: "fuel_chain_break",
    originDate: "2026-01-06",
    dateDetected: "2026-01-06",
  }),
  row({
    id: "d",
    aircraftTail: null,
    sequenceNo: null,
    description: "July YoY flying hours ratio 5.24x",
    category: "YoY Flying Hours",
    severity: "Warning",
    code: "large_yoy_variance",
    originDate: "2026-07-01",
    dateDetected: "2026-07-01",
  }),
];

describe("data quality flag search", () => {
  it("trims and splits on whitespace", () => {
    expect(dataQualitySearchTokens("  RP-C   10  ")).toEqual(["rp-c", "10"]);
    expect(dataQualitySearchTokens("   ")).toEqual([]);
  });

  it("matches registration, sequence, and description case-insensitively", () => {
    const byTail = filterDataQualityFlags(sample, { search: "rp-c200" });
    expect(byTail.map((flag) => flag.id)).toEqual(["a"]);

    const bySequence = filterDataQualityFlags(sample, { search: "11" });
    expect(bySequence.map((flag) => flag.id)).toEqual(["c"]);

    const byDescription = filterDataQualityFlags(sample, {
      search: "FLYING HOURS",
    });
    expect(byDescription.map((flag) => flag.id)).toEqual(["d"]);
  });

  it("matches partial text and every word", () => {
    expect(
      filterDataQualityFlags(sample, { search: "c100 fuel" }).map((f) => f.id)
    ).toEqual(["b", "c"]);
    expect(
      filterDataQualityFlags(sample, { search: "c100 oil" })
    ).toEqual([]);
    expect(
      filterDataQualityFlags(sample, { search: "chain" }).map((f) => f.category)
    ).toEqual(["Fuel Chain"]);
  });

  it("returns no rows for a query that matches nothing", () => {
    expect(filterDataQualityFlags(sample, { search: "does-not-exist" })).toEqual(
      []
    );
  });

  it("restores the filtered set when search is cleared", () => {
    const narrowed = filterDataQualityFlags(sample, {
      aircraft: "RP-C100",
      search: "critical",
    });
    expect(narrowed.map((f) => f.id)).toEqual(["b"]);
    const cleared = filterDataQualityFlags(sample, {
      aircraft: "RP-C100",
      search: "   ",
    });
    expect(cleared.map((f) => f.id)).toEqual(["b", "c"]);
  });
});

describe("data quality flag filters", () => {
  it("combines aircraft, severity, category, and status", () => {
    const matched = filterDataQualityFlags(sample, {
      aircraft: " rp-c100 ",
      severity: "Warning",
      category: "Fuel Chain",
      status: "Open",
      search: "prior",
    });
    expect(matched.map((flag) => flag.id)).toEqual(["c"]);
  });

  it("keeps a stable order and does not duplicate rows across pages", () => {
    const filtered = filterDataQualityFlags(sample, {});
    expect(filtered.map((flag) => flag.id)).toEqual(["d", "b", "c", "a"]);
    const again = filterDataQualityFlags(sample, {});
    expect(again.map((flag) => flag.id)).toEqual(
      filtered.map((flag) => flag.id)
    );

    const page1 = paginateDataQualityFlags(filtered, 1, 2);
    const page2 = paginateDataQualityFlags(filtered, 2, 2);
    const ids = [...page1.results, ...page2.results].map((flag) => flag.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(filtered.map((flag) => flag.id));
  });
});

describe("data quality flag pagination", () => {
  const rows = Array.from({ length: 26 }, (_, index) =>
    row({
      id: `r-${index + 1}`,
      sequenceNo: String(index + 1),
      aircraftTail: `RP-C${String(index + 1).padStart(3, "0")}`,
      originDate: "2026-03-01",
      dateDetected: "2026-03-01",
    })
  );

  it("computes the visible range and clamps invalid pages", () => {
    const first = paginateDataQualityFlags(rows, 1, 10);
    expect(first).toMatchObject({
      page: 1,
      pageSize: 10,
      totalRecords: 26,
      totalPages: 3,
      startRecord: 1,
      endRecord: 10,
    });
    expect(first.results).toHaveLength(10);

    const last = paginateDataQualityFlags(rows, 99, 10);
    expect(last.page).toBe(3);
    expect(last.startRecord).toBe(21);
    expect(last.endRecord).toBe(26);
    expect(last.results).toHaveLength(6);

    expect(clampDataQualityFlagPage(0, 26, 10)).toBe(1);
    expect(clampDataQualityFlagPage(Number.NaN, 26, 10)).toBe(1);
  });

  it("clamps a page past the end when the page size changes", () => {
    expect(paginateDataQualityFlags(rows, 3, 25)).toMatchObject({
      page: 2,
      pageSize: 25,
      totalPages: 2,
      startRecord: 26,
      endRecord: 26,
    });
    expect(paginateDataQualityFlags(rows, 2, 25).results).toHaveLength(1);
  });

  it("handles an empty list as 0–0 of 0", () => {
    expect(paginateDataQualityFlags([], 4, 10)).toMatchObject({
      page: 1,
      totalRecords: 0,
      totalPages: 1,
      startRecord: 0,
      endRecord: 0,
      results: [],
    });
  });

  it("does not offer 500 as a modal page size", () => {
    expect(normalizeDataQualityFlagPageSize(500)).toBe(100);
    expect(normalizeDataQualityFlagPageSize(10)).toBe(10);
    expect(normalizeDataQualityFlagPageSize(25)).toBe(25);
    expect(normalizeDataQualityFlagPageSize(50)).toBe(50);
  });
});

describe("flag severity assignment", () => {
  it("maps oil flags the same way as the matching fuel flags", () => {
    const missingOil = enrichDataQualityFlag(
      {
        code: "missing_oil_fields",
        message: "oil prior or after on-blocks is missing; oil counted as 0",
        sequenceNo: "4",
        aircraftTail: "RP-C1",
        originDate: "2026-04-01",
      },
      0
    );
    const negativeOil = enrichDataQualityFlag(
      {
        code: "negative_oil_consumed",
        message: "oil_consumed=-1 (AFTER ON-BLKS exceeds PRIOR DEP.)",
        sequenceNo: "5",
        aircraftTail: "RP-C1",
        originDate: "2026-04-02",
      },
      1
    );
    expect(missingOil.category).toBe("Oil Fields");
    expect(missingOil.severity).toBe("Warning");
    expect(missingOil.status).toBe("Open");
    expect(negativeOil.category).toBe("Oil Consumed");
    expect(negativeOil.severity).toBe("Critical");
  });
});
