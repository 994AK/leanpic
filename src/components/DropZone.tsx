import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { FileImage, Folder, Lock, Upload } from "lucide-react";
import type { DragEvent } from "react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

interface DropZoneProps {
  disabled: boolean;
  variant?: "hero" | "compact";
  onPaths: (paths: string[]) => void;
}

export function DropZone({ disabled, variant = "compact", onPaths }: DropZoneProps) {
  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent((event) => {
      if (!disabled && event.payload.type === "drop") {
        onPaths(event.payload.paths);
      }
    });

    return () => {
      unlisten.then((dispose) => dispose());
    };
  }, [disabled, onPaths]);

  async function chooseFiles() {
    if (disabled) return;
    const selected = await open({
      multiple: true,
      directory: false,
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "avif"] }],
    });
    const paths = Array.isArray(selected) ? selected : selected ? [selected] : [];
    onPaths(paths);
  }

  async function chooseFolder() {
    if (disabled) return;
    const selected = await open({
      multiple: true,
      directory: true,
    });
    const paths = Array.isArray(selected) ? selected : selected ? [selected] : [];
    onPaths(paths);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (disabled) return;
    const paths = Array.from(event.dataTransfer.files)
      .map((file) =>
        "path" in file ? String((file as File & { path?: string }).path ?? "") : "",
      )
      .filter(Boolean);
    onPaths(paths);
  }

  if (variant === "compact") {
    return (
      <div
        className="flex items-center gap-2"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        aria-disabled={disabled}
      >
        <Button type="button" variant="outline" size="sm" onClick={chooseFiles} disabled={disabled}>
          <FileImage data-icon="inline-start" />
          添加
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={chooseFolder} disabled={disabled}>
          <Folder data-icon="inline-start" />
          文件夹
        </Button>
      </div>
    );
  }

  return (
    <div
      className="drop-hero"
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
      aria-disabled={disabled}
    >
      <div className="flex min-h-[360px] flex-col items-center justify-center gap-4 p-6 text-center sm:p-8">
        <div className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
          <Upload className="size-7" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-medium tracking-normal">拖入图片或文件夹</h1>
          <p className="text-sm text-muted-foreground">
            本地处理，不上传云端。
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={chooseFiles} disabled={disabled}>
            <FileImage data-icon="inline-start" />
            选择图片
          </Button>
          <Button type="button" variant="outline" onClick={chooseFolder} disabled={disabled}>
            <Folder data-icon="inline-start" />
            选择文件夹
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          <span>JPG / PNG / WebP / AVIF</span>
          <span className="inline-flex items-center gap-1">
            <Lock className="size-3.5" aria-hidden="true" />
            只读原图，默认输出到 compressed
          </span>
        </div>
      </div>
    </div>
  );
}
