export type CompressPreset = "lossless" | "recommended" | "extreme" | "web" | "social";
export type OutputFormat = "original" | "jpg" | "png" | "webp" | "avif";
export type ItemStatus = "ready" | "error";
export type ResultStatus = "success" | "skipped_larger" | "skipped_unsupported" | "failed";
export type DisplayItemStatus = ItemStatus | ResultStatus | "processing";

export interface ImageItem {
  id: string;
  inputPath: string;
  relativePath: string;
  inputBytes: number;
  width: number;
  height: number;
  format: string;
  status: ItemStatus;
  error?: string | null;
}

export interface CompressOptions {
  preset: CompressPreset;
  outputFormat: OutputFormat;
  outputDir: string;
  overwrite: boolean;
  allowLarger: boolean;
  keepMetadata: boolean;
  keepIccProfile: boolean;
  preserveStructure: boolean;
  maxWidth: string;
  maxHeight: string;
  cropX: string;
  cropY: string;
  cropWidth: string;
  cropHeight: string;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CompressRequest {
  inputPaths: string[];
  outputDir?: string | null;
  preset: CompressPreset;
  outputFormat: OutputFormat;
  overwrite: boolean;
  allowLarger: boolean;
  keepMetadata: boolean;
  keepIccProfile: boolean;
  preserveStructure: boolean;
  maxWidth?: number | null;
  maxHeight?: number | null;
  crop?: CropRect | null;
}

export interface CompressResult {
  inputPath: string;
  outputPath?: string | null;
  relativePath: string;
  inputBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
  width: number;
  height: number;
  outputWidth: number;
  outputHeight: number;
  inputFormat: string;
  outputFormat: string;
  elapsedMs: number;
  status: ResultStatus;
  error?: string | null;
}

export interface ReportTotals {
  processedCount: number;
  successCount: number;
  skippedCount: number;
  failedCount: number;
  inputBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
  elapsedMs: number;
  totalMegapixels: number;
  megapixelsPerSecond: number;
}

export interface CompressReport {
  outputDir: string;
  reportPath: string;
  results: CompressResult[];
  totals: ReportTotals;
}

export interface ActiveBatch {
  inputPaths: string[];
  inputPathSet: ReadonlySet<string>;
  request: CompressRequest;
  startedAt: number;
  completed: number;
  total: number;
  latestResult?: CompressResult | null;
}

export interface ProgressPayload {
  completed: number;
  total: number;
  result: CompressResult;
}

export interface PreviewAsset {
  path: string;
  url: string;
}
