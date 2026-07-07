import type { ImageItem } from "@/lib/types";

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
