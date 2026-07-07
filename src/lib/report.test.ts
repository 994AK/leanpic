import { describe, expect, it } from "vitest";
import { formatBytes, summarizeResults } from "./report";
import { CompressResult } from "./types";

function result(overrides: Partial<CompressResult>): CompressResult {
  return {
    inputPath: "/tmp/input.jpg",
    outputPath: "/tmp/output.jpg",
    relativePath: "input.jpg",
    inputBytes: 1000,
    outputBytes: 500,
    savedBytes: 500,
    savedPercent: 50,
    width: 10,
    height: 10,
    outputWidth: 10,
    outputHeight: 10,
    inputFormat: "jpg",
    outputFormat: "jpg",
    elapsedMs: 10,
    status: "success",
    error: null,
    ...overrides,
  };
}

describe("report helpers", () => {
  it("formats byte values", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.50 KB");
    expect(formatBytes(-1048576)).toBe("-1.00 MB");
  });

  it("summarizes empty reports without division by zero", () => {
    expect(summarizeResults([])).toMatchObject({
      processedCount: 0,
      savedPercent: 0,
      megapixelsPerSecond: 0,
    });
  });

  it("computes aggregate status counts and savings", () => {
    const summary = summarizeResults([
      result({ inputBytes: 2000, outputBytes: 1000, status: "success" }),
      result({ inputBytes: 1000, outputBytes: 1000, status: "skipped_larger" }),
      result({ inputBytes: 500, outputBytes: 500, status: "failed" }),
      result({ inputBytes: 250, outputBytes: 250, status: "skipped_unsupported" }),
    ]);

    expect(summary.processedCount).toBe(4);
    expect(summary.successCount).toBe(1);
    expect(summary.skippedCount).toBe(2);
    expect(summary.failedCount).toBe(1);
    expect(summary.savedBytes).toBe(1000);
    expect(summary.savedPercent).toBeCloseTo(26.667, 2);
  });
});
