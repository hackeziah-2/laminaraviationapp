/** @vitest-environment jsdom */
import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { DataQualityFlag } from "../../types/dashboardReport.types";
import { DataQualityFlagsModal } from "./DataQualityFlagsModal";

vi.mock("../../api/aircraftApi", () => ({
  getAircraftListOrdered: vi.fn(async () => []),
}));

vi.mock("../../api/aircraftTechnicalLogApi", () => ({
  getAircraftTechnicalLogs: vi.fn(),
  getAircraftTechnicalLogById: vi.fn(),
}));

const flags: DataQualityFlag[] = Array.from({ length: 12 }, (_, index) => {
  const n = index + 1;
  const critical = n === 2;
  return {
    code: critical ? "negative_fuel_consumed" : "missing_fuel_fields",
    message: critical
      ? "fuel_consumed=-4 (AFTER ON-BLKS exceeds PRIOR DEP.)"
      : `fuel tank quantities are missing on leg ${n}`,
    sequenceNo: String(1000 + n),
    aircraftTail: n <= 6 ? "RP-C100" : "RP-C200",
    originDate: `2026-01-${String(n).padStart(2, "0")}`,
  };
});

function renderModal(
  extra?: Partial<ComponentProps<typeof DataQualityFlagsModal>>
) {
  return render(
    <MemoryRouter>
      <DataQualityFlagsModal
        open
        onOpenChange={vi.fn()}
        flags={flags}
        {...extra}
      />
    </MemoryRouter>
  );
}

describe("DataQualityFlagsModal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("pages the report flags and disables Previous on the first page", () => {
    renderModal();
    expect(screen.getByText("1–10")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).not.toBeDisabled();
    expect(screen.queryByText("1012")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("11–12")).toBeTruthy();
    expect(screen.getByText("1012")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous" })).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("1–10")).toBeTruthy();
  });

  it("resets to page 1 when rows per page changes", () => {
    renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("11–12")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: /Rows per page/i }), {
      target: { value: "25" },
    });
    expect(screen.getByText("1–12")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("debounces search, then clears back to the full set on page 1", async () => {
    renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.change(screen.getByLabelText("Search data quality flags"), {
      target: { value: "  RP-C200 missing  " },
    });
    expect(screen.getByText("11–12")).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    expect(screen.getByText("1–6")).toBeTruthy();
    expect(screen.queryByText("11–12")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("1–10")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
  });

  it("combines search with aircraft, severity, and status", async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText("Aircraft"), {
      target: { value: "RP-C100" },
    });
    fireEvent.change(screen.getByLabelText("Severity"), {
      target: { value: "Critical" },
    });
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "Open" },
    });
    fireEvent.change(screen.getByLabelText("Search data quality flags"), {
      target: { value: "FUEL_CONSUMED" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.getByText("1–1")).toBeTruthy();
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0);
  });

  it("shows an empty match state and an error state", async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText("Search data quality flags"), {
      target: { value: "no-such-flag" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.getByText("No data quality flags match")).toBeTruthy();
    expect(screen.getByText("0–0")).toBeTruthy();

    cleanup();
    renderModal({ flags: [], errorMessage: "Report request failed." });
    expect(screen.getByText("Couldn't load data quality flags")).toBeTruthy();
    expect(screen.getAllByText("Report request failed.").length).toBeGreaterThan(0);
  });
});
