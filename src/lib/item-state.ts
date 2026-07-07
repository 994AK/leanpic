import type {
  ActiveBatch,
  CompressReport,
  CompressRequest,
  CompressResult,
  DisplayItemStatus,
  ImageItem,
  ProgressPayload,
} from "@/lib/types";

export interface ItemStateChange {
  items: ImageItem[];
  selectedPath: string | null;
}

export interface AppendItemStateChange extends ItemStateChange {
  addedCount: number;
}

export interface RemoveItemStateChange extends ItemStateChange {
  removed: boolean;
}

export function createActiveBatch(
  inputPaths: string[],
  request: CompressRequest,
  startedAt = Date.now(),
): ActiveBatch {
  return {
    inputPaths,
    inputPathSet: new Set(inputPaths),
    request,
    startedAt,
    completed: 0,
    total: inputPaths.length,
    latestResult: null,
  };
}

export function mergeProgressResult(
  results: Record<string, CompressResult>,
  payload: ProgressPayload,
): Record<string, CompressResult> {
  return {
    ...results,
    [payload.result.inputPath]: payload.result,
  };
}

export function reconcileReportResults(report: CompressReport): Record<string, CompressResult> {
  return Object.fromEntries(report.results.map((result) => [result.inputPath, result]));
}

export function updateActiveBatchProgress(
  activeBatch: ActiveBatch | null,
  payload: ProgressPayload,
): ActiveBatch | null {
  if (!activeBatch) return activeBatch;

  return {
    ...activeBatch,
    completed: payload.completed,
    latestResult: payload.result,
  };
}

export function getDisplayItemStatus(
  item: ImageItem,
  result: CompressResult | undefined,
  activeBatch: ActiveBatch | null,
): DisplayItemStatus {
  if (result) return result.status;
  if (item.status !== "ready") return item.status;
  if (activeBatch?.inputPathSet.has(item.inputPath)) return "processing";
  return item.status;
}

export function appendScannedItems(
  currentItems: ImageItem[],
  scannedItems: ImageItem[],
  selectedPath: string | null,
): AppendItemStateChange {
  const seen = new Set(currentItems.map((item) => item.inputPath));
  const additions: ImageItem[] = [];

  for (const item of scannedItems) {
    if (seen.has(item.inputPath)) continue;
    seen.add(item.inputPath);
    additions.push(item);
  }

  const items = additions.length > 0 ? [...currentItems, ...additions] : currentItems;
  const selectedStillExists =
    selectedPath !== null && items.some((item) => item.inputPath === selectedPath);

  return {
    items,
    selectedPath: selectedStillExists
      ? selectedPath
      : additions[0]?.inputPath ?? items[0]?.inputPath ?? null,
    addedCount: additions.length,
  };
}

export function removeImageItem(
  currentItems: ImageItem[],
  selectedPath: string | null,
  removedPath: string,
): RemoveItemStateChange {
  const removedIndex = currentItems.findIndex((item) => item.inputPath === removedPath);
  if (removedIndex === -1) {
    return {
      items: currentItems,
      selectedPath,
      removed: false,
    };
  }

  const items = currentItems.filter((item) => item.inputPath !== removedPath);
  if (selectedPath !== removedPath) {
    return {
      items,
      selectedPath: selectedPath && items.some((item) => item.inputPath === selectedPath)
        ? selectedPath
        : items[0]?.inputPath ?? null,
      removed: true,
    };
  }

  return {
    items,
    selectedPath:
      items[removedIndex]?.inputPath ??
      items[removedIndex - 1]?.inputPath ??
      items[0]?.inputPath ??
      null,
    removed: true,
  };
}
