import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/report";
import { previewAsset } from "@/lib/tauri";
import { getDisplayItemStatus } from "@/lib/item-state";
import type { ActiveBatch, CompressResult, ImageItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ImageListProps {
  items: ImageItem[];
  results: Record<string, CompressResult>;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  onRemove: (path: string) => void;
  removeDisabled?: boolean;
  activeBatch?: ActiveBatch | null;
}

const statusLabels: Record<string, string> = {
  ready: "就绪",
  processing: "处理中",
  error: "错误",
  success: "完成",
  failed: "失败",
  skipped_larger: "已跳过",
  skipped_unsupported: "不支持",
};

export function ImageList({
  items,
  results,
  selectedPath,
  onSelect,
  onRemove,
  removeDisabled = false,
  activeBatch = null,
}: ImageListProps) {
  if (items.length === 0) {
    return (
      <div className="grid h-full place-items-center px-4 text-sm text-muted-foreground">
        还没有图片
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto" role="list" aria-label="已扫描图片">
      {items.map((item) => {
        const result = results[item.inputPath];
        const selected = selectedPath === item.inputPath;
        const status = getDisplayItemStatus(item, result, activeBatch);
        const statusKey = String(status);
        const outputLabel = result ? formatBytes(result.outputBytes) : formatBytes(item.inputBytes);
        const savedLabel = result
          ? `减少 ${result.savedPercent.toFixed(1)}%`
          : `${item.width} x ${item.height}`;

        return (
          <div
            className={cn(
              "group grid grid-cols-[minmax(0,1fr)_28px] items-center border-b border-border/60 pr-2 transition-colors hover:bg-muted/50",
              selected && "bg-muted",
            )}
            key={item.inputPath}
            role="listitem"
          >
            <button
              type="button"
              className="grid min-w-0 grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 text-left"
              onClick={() => onSelect(item.inputPath)}
              aria-current={selected}
            >
              <ImageThumb item={item} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.relativePath}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {savedLabel} · {item.format.toUpperCase()}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="text-xs text-muted-foreground">{outputLabel}</span>
                <Badge variant={statusKey === "failed" || statusKey === "error" ? "destructive" : "secondary"}>
                  {statusLabels[statusKey] ?? statusKey}
                </Badge>
              </span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground opacity-60 hover:opacity-100"
              aria-label={`删除 ${item.relativePath}`}
              disabled={removeDisabled}
              onClick={() => onRemove(item.inputPath)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

function ImageThumb({ item }: { item: ImageItem }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);

    previewAsset(item.inputPath)
      .then((asset) => {
        if (!cancelled) setUrl(asset.url);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [item.inputPath]);

  return (
    <span className="grid size-11 place-items-center overflow-hidden rounded-md bg-muted text-[10px] font-medium text-muted-foreground">
      {url ? (
        <img className="size-full object-cover" src={url} alt="" loading="lazy" />
      ) : (
        item.format.toUpperCase()
      )}
    </span>
  );
}
