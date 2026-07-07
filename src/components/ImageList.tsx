import { formatBytes } from "../lib/report";
import { CompressResult, ImageItem } from "../lib/types";

interface ImageListProps {
  items: ImageItem[];
  results: Record<string, CompressResult>;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

export function ImageList({ items, results, selectedPath, onSelect }: ImageListProps) {
  if (items.length === 0) {
    return <div className="empty-list">No images scanned</div>;
  }

  return (
    <div className="image-list" role="listbox" aria-label="Scanned images">
      <div className="list-header">
        <span>Name</span>
        <span>Original</span>
        <span>New</span>
        <span>Status</span>
      </div>
      {items.map((item) => {
        const result = results[item.inputPath];
        const selected = selectedPath === item.inputPath;
        const status = result?.status ?? item.status;
        return (
          <button
            type="button"
            className={selected ? "image-row selected" : "image-row"}
            key={item.inputPath}
            onClick={() => onSelect(item.inputPath)}
            role="option"
            aria-selected={selected}
          >
            <span className="file-name" title={item.inputPath}>
              {item.relativePath}
              <small>
                {item.width} x {item.height} · {item.format.toUpperCase()}
              </small>
            </span>
            <span>{formatBytes(item.inputBytes)}</span>
            <span>{result ? formatBytes(result.outputBytes) : "-"}</span>
            <span className={`status-pill ${status}`}>{status}</span>
          </button>
        );
      })}
    </div>
  );
}
