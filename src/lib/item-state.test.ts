import { describe, expect, it } from "vitest";
import { appendScannedItems, removeImageItem } from "@/lib/item-state";
import type { ImageItem } from "@/lib/types";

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
});
