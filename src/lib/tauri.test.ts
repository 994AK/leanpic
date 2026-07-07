import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CompressOptions,
  CompressReport,
  CompressResult,
  ImageItem,
  ProgressPayload,
} from "./types";

const tauriMocks = {
  convertFileSrc: vi.fn((path: string) => `asset://${path}`),
  invoke: vi.fn(),
  listen: vi.fn(),
  openPath: vi.fn(),
};

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: tauriMocks.convertFileSrc,
  invoke: tauriMocks.invoke,
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: tauriMocks.listen,
}));

vi.mock("@tauri-apps/plugin-opener", () => ({
  openPath: tauriMocks.openPath,
}));

let tauri: typeof import("./tauri");

const baseOptions: CompressOptions = {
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

describe("buildRequest", () => {
  beforeAll(async () => {
    tauri = await import("./tauri");
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes optional numeric fields", () => {
    const request = tauri.buildRequest(["/tmp/a.png"], {
      ...baseOptions,
      maxWidth: "1200.9",
      maxHeight: "nope",
      cropX: "10",
      cropY: "",
      cropWidth: "40",
      cropHeight: "50",
    });

    expect(request.maxWidth).toBe(1200);
    expect(request.maxHeight).toBeNull();
    expect(request.crop).toEqual({ x: 10, y: 0, width: 40, height: 50 });
  });

  it("omits crop when dimensions are incomplete", () => {
    const request = tauri.buildRequest(["/tmp/a.png"], {
      ...baseOptions,
      cropWidth: "40",
    });

    expect(request.crop).toBeNull();
  });

  it("invokes scan_paths with input paths", async () => {
    const items: ImageItem[] = [];
    tauriMocks.invoke.mockResolvedValueOnce(items);

    await expect(tauri.scanPaths(["/tmp/a.png"])).resolves.toBe(items);
    expect(tauriMocks.invoke).toHaveBeenCalledWith("scan_paths", {
      inputPaths: ["/tmp/a.png"],
    });
  });

  it("invokes compress_images with the request payload", async () => {
    const request = tauri.buildRequest(["/tmp/a.png"], baseOptions);
    const report: CompressReport = {
      outputDir: "/tmp/out",
      reportPath: "/tmp/out/report.json",
      results: [],
      totals: {
        processedCount: 0,
        successCount: 0,
        skippedCount: 0,
        failedCount: 0,
        inputBytes: 0,
        outputBytes: 0,
        savedBytes: 0,
        savedPercent: 0,
        elapsedMs: 0,
        totalMegapixels: 0,
        megapixelsPerSecond: 0,
      },
    };
    tauriMocks.invoke.mockResolvedValueOnce(report);

    await expect(tauri.compressImages(request)).resolves.toBe(report);
    expect(tauriMocks.invoke).toHaveBeenCalledWith("compress_images", { request });
  });

  it("converts preview paths when the backend leaves url empty", async () => {
    tauriMocks.invoke.mockResolvedValueOnce({ path: "/tmp/a.png", url: "" });

    await expect(tauri.previewAsset("/tmp/a.png")).resolves.toEqual({
      path: "/tmp/a.png",
      url: "asset:///tmp/a.png",
    });
    expect(tauriMocks.invoke).toHaveBeenCalledWith("preview_asset", {
      path: "/tmp/a.png",
    });
    expect(tauriMocks.convertFileSrc).toHaveBeenCalledWith("/tmp/a.png");
  });

  it("passes progress event payloads to the callback", async () => {
    const result: CompressResult = {
      inputPath: "/tmp/a.png",
      outputPath: "/tmp/out/a.png",
      relativePath: "a.png",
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
      elapsedMs: 1,
      status: "success",
      error: null,
    };
    const payload: ProgressPayload = { completed: 1, total: 1, result };
    const dispose = vi.fn();
    tauriMocks.listen.mockImplementationOnce((_event, handler) => {
      handler({ payload });
      return Promise.resolve(dispose);
    });
    const onProgress = vi.fn();

    await expect(tauri.listenProgress(onProgress)).resolves.toBe(dispose);
    expect(tauriMocks.listen).toHaveBeenCalledWith(
      "compress-progress",
      expect.any(Function),
    );
    expect(onProgress).toHaveBeenCalledWith(payload);
  });

  it("opens the output folder path", async () => {
    tauriMocks.openPath.mockResolvedValueOnce(undefined);

    await expect(tauri.openOutputFolder("/tmp/out")).resolves.toBeUndefined();
    expect(tauriMocks.openPath).toHaveBeenCalledWith("/tmp/out");
  });
});
