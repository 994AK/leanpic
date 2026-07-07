import { describe, expect, it } from "vitest";
import {
  appendScannedItems,
  createActiveBatch,
  getDisplayItemStatus,
  mergeProgressResult,
  reconcileReportResults,
  removeImageItem,
  updateActiveBatchProgress,
} from "@/lib/item-state";
import type {
  CompressOptions,
  CompressReport,
  CompressRequest,
  CompressResult,
  ImageItem,
  ProgressPayload,
} from "@/lib/types";

function image(inputPath: string): ImageItem {
  return {
    id: inputPath,
    inputPath,
    relativePath: inputPath.split("/").at(-1) ?? inputPath,
    inputBytes: 100,
    width: 10,
    height: 10,
    format: "png",
    status: "ready",
    error: null,
  };
}

const request: CompressRequest = {
  inputPaths: ["/tmp/a.png", "/tmp/b.png"],
  outputDir: null,
  preset: "recommended",
  outputFormat: "original",
  overwrite: false,
  allowLarger: false,
  keepMetadata: false,
  keepIccProfile: false,
  preserveStructure: true,
  maxWidth: null,
  maxHeight: null,
  crop: null,
};

const options: CompressOptions = {
  preset: "recommended",
  outputFormat: "original",
  outputDir: "",
  overwrite: false,
  allowLarger: false,
  keepMetadata: false,
  keepIccProfile: false,
  preserveStructure: true,
  maxWidth: "",
  maxHeight: "",
  cropX: "",
  cropY: "",
  cropWidth: "",
  cropHeight: "",
};

function result(inputPath: string, overrides: Partial<CompressResult> = {}): CompressResult {
  return {
    inputPath,
    outputPath: `/tmp/out/${inputPath.split("/").at(-1) ?? "image"}`,
    relativePath: inputPath.split("/").at(-1) ?? inputPath,
    inputBytes: 100,
    outputBytes: 50,
    savedBytes: 50,
    savedPercent: 50,
    width: 10,
    height: 10,
    outputWidth: 10,
    outputHeight: 10,
    inputFormat: "png",
    outputFormat: "png",
    elapsedMs: 10,
    status: "success",
    error: null,
    ...overrides,
  };
}

describe("item state", () => {
  it("appends newly scanned images without replacing the current list", () => {
    const first = image("/tmp/a.png");
    const second = image("/tmp/b.png");

    const next = appendScannedItems([first], [second], first.inputPath);

    expect(next.items).toEqual([first, second]);
    expect(next.selectedPath).toBe(first.inputPath);
    expect(next.addedCount).toBe(1);
  });

  it("deduplicates repeated paths while adding files", () => {
    const first = image("/tmp/a.png");
    const duplicate = image("/tmp/a.png");
    const second = image("/tmp/b.png");

    const next = appendScannedItems([first], [duplicate, second, second], null);

    expect(next.items.map((item) => item.inputPath)).toEqual([
      "/tmp/a.png",
      "/tmp/b.png",
    ]);
    expect(next.selectedPath).toBe(second.inputPath);
    expect(next.addedCount).toBe(1);
  });

  it("selects the next image after removing the selected one", () => {
    const first = image("/tmp/a.png");
    const second = image("/tmp/b.png");
    const third = image("/tmp/c.png");

    const next = removeImageItem([first, second, third], second.inputPath, second.inputPath);

    expect(next.items).toEqual([first, third]);
    expect(next.selectedPath).toBe(third.inputPath);
    expect(next.removed).toBe(true);
  });

  it("keeps the selection when removing a different image", () => {
    const first = image("/tmp/a.png");
    const second = image("/tmp/b.png");

    const next = removeImageItem([first, second], second.inputPath, first.inputPath);

    expect(next.items).toEqual([second]);
    expect(next.selectedPath).toBe(second.inputPath);
    expect(next.removed).toBe(true);
  });

  it("creates an active batch without mutating editable options", () => {
    const activeBatch = createActiveBatch(["/tmp/a.png", "/tmp/b.png"], request, 1234);

    expect(activeBatch).toMatchObject({
      inputPaths: ["/tmp/a.png", "/tmp/b.png"],
      request,
      startedAt: 1234,
      completed: 0,
      total: 2,
      latestResult: null,
    });
    expect(activeBatch.inputPathSet.has("/tmp/a.png")).toBe(true);
    expect(options.outputFormat).toBe("original");
  });

  it("merges progress without removing pending batch paths", () => {
    const payload: ProgressPayload = {
      completed: 1,
      total: 2,
      result: result("/tmp/a.png"),
    };

    expect(Object.keys(mergeProgressResult({}, payload))).toEqual(["/tmp/a.png"]);
  });

  it("updates active batch progress with the latest completed result", () => {
    const activeBatch = createActiveBatch(["/tmp/a.png", "/tmp/b.png"], request, 1234);
    const payload: ProgressPayload = {
      completed: 1,
      total: 2,
      result: result("/tmp/a.png"),
    };

    const next = updateActiveBatchProgress(activeBatch, payload);

    expect(next?.completed).toBe(1);
    expect(next?.latestResult?.inputPath).toBe("/tmp/a.png");
    expect(next?.inputPaths).toEqual(["/tmp/a.png", "/tmp/b.png"]);
    expect(next?.inputPathSet.has("/tmp/b.png")).toBe(true);
  });

  it("reconciles final report results by input path", () => {
    const report: CompressReport = {
      outputDir: "/tmp/out",
      reportPath: "/tmp/out/report.json",
      results: [result("/tmp/a.png"), result("/tmp/b.png", { status: "failed" })],
      totals: {
        processedCount: 2,
        successCount: 1,
        skippedCount: 0,
        failedCount: 1,
        inputBytes: 200,
        outputBytes: 150,
        savedBytes: 50,
        savedPercent: 25,
        elapsedMs: 20,
        totalMegapixels: 0.0002,
        megapixelsPerSecond: 0.01,
      },
    };

    expect(Object.keys(reconcileReportResults(report))).toEqual(["/tmp/a.png", "/tmp/b.png"]);
  });

  it("shows active batch items as processing until a result arrives", () => {
    const item = image("/tmp/a.png");
    const activeBatch = createActiveBatch([item.inputPath], request, 1234);

    expect(getDisplayItemStatus(item, undefined, activeBatch)).toBe("processing");
    expect(getDisplayItemStatus(item, result(item.inputPath), activeBatch)).toBe("success");
  });
});
