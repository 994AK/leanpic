import { CompressResult, ReportTotals } from "./types";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "0 B";
  const sign = bytes < 0 ? "-" : "";
  let value = Math.abs(bytes);
  const units = ["B", "KB", "MB", "GB", "TB"];
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const precision = unit === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${sign}${value.toFixed(precision)} ${units[unit]}`;
}

export function summarizeResults(results: CompressResult[]): ReportTotals {
  const inputBytes = results.reduce((sum, result) => sum + result.inputBytes, 0);
  const outputBytes = results.reduce((sum, result) => sum + result.outputBytes, 0);
  const savedBytes = inputBytes - outputBytes;
  const elapsedMs = results.reduce((sum, result) => sum + result.elapsedMs, 0);
  const totalMegapixels = results.reduce(
    (sum, result) => sum + (result.width * result.height) / 1_000_000,
    0,
  );

  return {
    processedCount: results.length,
    successCount: results.filter((result) => result.status === "success").length,
    skippedCount: results.filter((result) => result.status.startsWith("skipped")).length,
    failedCount: results.filter((result) => result.status === "failed").length,
    inputBytes,
    outputBytes,
    savedBytes,
    savedPercent: inputBytes > 0 ? (savedBytes / inputBytes) * 100 : 0,
    elapsedMs,
    totalMegapixels,
    megapixelsPerSecond: elapsedMs > 0 ? totalMegapixels / (elapsedMs / 1000) : 0,
  };
}
