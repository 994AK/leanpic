import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { DragEvent } from "react";
import { useEffect } from "react";

interface DropZoneProps {
  disabled: boolean;
  onPaths: (paths: string[]) => void;
}

export function DropZone({ disabled, onPaths }: DropZoneProps) {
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

  return (
    <div
      className="drop-zone"
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
      aria-disabled={disabled}
    >
      <div>
        <strong>Drop images or folders</strong>
        <span>JPG, PNG, WebP, AVIF</span>
      </div>
      <div className="drop-actions">
        <button type="button" onClick={chooseFiles} disabled={disabled}>
          Add files
        </button>
        <button type="button" onClick={chooseFolder} disabled={disabled}>
          Add folder
        </button>
      </div>
    </div>
  );
}
