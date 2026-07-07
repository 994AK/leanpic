import { useEffect, useState } from "react";
import {
  AppPanel,
  AppPanelDescription,
  AppPanelHeader,
  AppPanelTitle,
} from "@/components/AppPanel";
import { Badge } from "@/components/ui/badge";
import { previewAsset } from "@/lib/tauri";
import { CompressResult, ImageItem, PreviewAsset } from "@/lib/types";

interface ComparePreviewProps {
  item?: ImageItem;
  result?: CompressResult;
}

const resultStatusLabels: Record<string, string> = {
  success: "完成",
  failed: "失败",
  skipped_larger: "已跳过",
  skipped_unsupported: "不支持",
};

export function ComparePreview({ item, result }: ComparePreviewProps) {
  const [before, setBefore] = useState<PreviewAsset | null>(null);
  const [after, setAfter] = useState<PreviewAsset | null>(null);

  useEffect(() => {
    let cancelled = false;
    setBefore(null);
    setAfter(null);

    async function load() {
      if (!item) return;

      const nextBefore = await previewAsset(item.inputPath);
      const nextAfter = result?.outputPath ? await previewAsset(result.outputPath) : null;
      if (!cancelled) {
        setBefore(nextBefore);
        setAfter(nextAfter);
      }
    }

    load().catch(() => {
      if (!cancelled) {
        setBefore(null);
        setAfter(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [item, result?.outputPath]);

  const hasAfter = Boolean(after);

  return (
    <AppPanel className="h-full">
      <AppPanelHeader>
        <div className="min-w-0">
          <AppPanelTitle>预览</AppPanelTitle>
          <AppPanelDescription className="truncate">
            {item ? item.relativePath : "选择一张图片"}
          </AppPanelDescription>
        </div>
        {result ? (
          <Badge variant={result.status === "failed" ? "destructive" : "secondary"}>
            {resultStatusLabels[result.status] ?? result.status}
          </Badge>
        ) : null}
      </AppPanelHeader>

      <div className="flex min-h-0 flex-1 flex-col p-3">
        {!item ? (
          <div className="preview-stage text-sm text-muted-foreground">
            选择一张图片查看预览
          </div>
        ) : (
          <div
            className={
              hasAfter
                ? "grid min-h-0 flex-1 grid-cols-2 gap-3"
                : "flex min-h-0 flex-1"
            }
          >
            <PreviewFrame label={hasAfter ? "原图" : undefined} asset={before} />
            {hasAfter ? <PreviewFrame label="压缩后" asset={after} /> : null}
          </div>
        )}
        {result?.error ? (
          <p className="mt-2 text-sm text-destructive">{result.error}</p>
        ) : null}
      </div>
    </AppPanel>
  );
}

function PreviewFrame({
  label,
  asset,
}: {
  label?: string;
  asset: PreviewAsset | null;
}) {
  return (
    <figure className="flex min-h-0 flex-1 flex-col gap-2">
      {label ? (
        <figcaption className="text-xs font-medium text-muted-foreground">{label}</figcaption>
      ) : null}
      <div className="preview-stage p-3">
        {asset ? (
          <img className="preview-image" src={asset.url} alt="" />
        ) : (
          <span className="text-sm text-muted-foreground">正在生成预览</span>
        )}
      </div>
    </figure>
  );
}
