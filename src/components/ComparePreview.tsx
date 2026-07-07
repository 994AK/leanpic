import { useEffect, useState } from "react";
import { previewAsset } from "../lib/tauri";
import { CompressResult, ImageItem, PreviewAsset } from "../lib/types";

interface ComparePreviewProps {
  item?: ImageItem;
  result?: CompressResult;
}

export function ComparePreview({ item, result }: ComparePreviewProps) {
  const [before, setBefore] = useState<PreviewAsset | null>(null);
  const [after, setAfter] = useState<PreviewAsset | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!item) {
        setBefore(null);
        setAfter(null);
        return;
      }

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

  return (
    <section className="panel preview-panel">
      <div className="panel-title">
        <h2>Preview</h2>
        {result ? <span className={`status-pill ${result.status}`}>{result.status}</span> : null}
      </div>
      <div className="preview-grid">
        <figure>
          <figcaption>Before</figcaption>
          {before ? <img src={before.url} alt="" /> : <div className="preview-empty" />}
        </figure>
        <figure>
          <figcaption>After</figcaption>
          {after ? <img src={after.url} alt="" /> : <div className="preview-empty" />}
        </figure>
      </div>
      {result?.error ? <p className="preview-error">{result.error}</p> : null}
    </section>
  );
}
