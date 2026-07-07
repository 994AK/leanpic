import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { openPath } from "@tauri-apps/plugin-opener";
import {
  CompressOptions,
  CompressReport,
  CompressRequest,
  ImageItem,
  PreviewAsset,
  ProgressPayload,
} from "./types";

function parseOptionalNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
}

export function buildRequest(inputPaths: string[], options: CompressOptions): CompressRequest {
  const cropWidth = parseOptionalNumber(options.cropWidth);
  const cropHeight = parseOptionalNumber(options.cropHeight);
  const crop =
    cropWidth && cropHeight
      ? {
          x: parseOptionalNumber(options.cropX) ?? 0,
          y: parseOptionalNumber(options.cropY) ?? 0,
          width: cropWidth,
          height: cropHeight,
        }
      : null;

  return {
    inputPaths,
    outputDir: options.outputDir.trim() || null,
    preset: options.preset,
    outputFormat: options.outputFormat,
    overwrite: options.overwrite,
    allowLarger: options.allowLarger,
    keepMetadata: options.keepMetadata,
    keepIccProfile: options.keepIccProfile,
    preserveStructure: options.preserveStructure,
    maxWidth: parseOptionalNumber(options.maxWidth),
    maxHeight: parseOptionalNumber(options.maxHeight),
    crop,
  };
}

export async function scanPaths(inputPaths: string[]): Promise<ImageItem[]> {
  return invoke<ImageItem[]>("scan_paths", { inputPaths });
}

export async function compressImages(request: CompressRequest): Promise<CompressReport> {
  return invoke<CompressReport>("compress_images", { request });
}

export async function previewAsset(path: string): Promise<PreviewAsset> {
  const asset = await invoke<PreviewAsset>("preview_asset", { path });
  return {
    ...asset,
    url: asset.url || convertFileSrc(asset.path),
  };
}

export async function listenProgress(
  onProgress: (payload: ProgressPayload) => void,
): Promise<UnlistenFn> {
  return listen<ProgressPayload>("compress-progress", (event) => onProgress(event.payload));
}

export async function openOutputFolder(path: string): Promise<void> {
  await openPath(path);
}
