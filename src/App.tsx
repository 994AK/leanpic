import { useCallback, useEffect, useMemo, useState } from "react";
import { ComparePreview } from "./components/ComparePreview";
import { CompressPanel } from "./components/CompressPanel";
import { DropZone } from "./components/DropZone";
import { ImageList } from "./components/ImageList";
import { ProgressBar } from "./components/ProgressBar";
import { buildRequest, compressImages, listenProgress, scanPaths } from "./lib/tauri";
import {
  CompressOptions,
  CompressReport,
  CompressResult,
  ImageItem,
  ProgressPayload,
} from "./lib/types";
import { formatBytes, summarizeResults } from "./lib/report";

const defaultOptions: CompressOptions = {
  preset: "recommended",
  outputFormat: "original",
  outputDir: "",
  overwrite: false,
  allowLarger: false,
  keepMetadata: false,
  keepIccProfile: false,
  preserveStructure: true,
  maxWidth: "",
  maxHeight: "",
  cropX: "",
  cropY: "",
  cropWidth: "",
  cropHeight: "",
};

export default function App() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [results, setResults] = useState<Record<string, CompressResult>>({});
  const [options, setOptions] = useState<CompressOptions>(defaultOptions);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [report, setReport] = useState<CompressReport | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const readyItems = useMemo(
    () => items.filter((item) => item.status === "ready"),
    [items],
  );

  useEffect(() => {
    const unsubscribe = listenProgress((payload: ProgressPayload) => {
      setCompleted(payload.completed);
      setResults((current) => ({
        ...current,
        [payload.result.inputPath]: payload.result,
      }));
    });

    return () => {
      unsubscribe.then((dispose) => dispose());
    };
  }, []);

  const selectedResult = selectedPath ? results[selectedPath] : undefined;
  const selectedItem = selectedPath
    ? items.find((item) => item.inputPath === selectedPath)
    : undefined;

  const summary = useMemo(() => {
    if (report) return report.totals;
    return summarizeResults(Object.values(results));
  }, [report, results]);

  const handlePaths = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return;
    setIsScanning(true);
    setMessage(null);
    try {
      const scanned = await scanPaths(paths);
      setItems(scanned);
      setSelectedPath(scanned[0]?.inputPath ?? null);
      setResults({});
      setReport(null);
      setCompleted(0);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setIsScanning(false);
    }
  }, []);

  async function handleCompress() {
    if (readyItems.length === 0 || isCompressing) return;

    setIsCompressing(true);
    setMessage(null);
    setReport(null);
    setCompleted(0);

    try {
      const request = buildRequest(
        readyItems.map((item) => item.inputPath),
        options,
      );
      const nextReport = await compressImages(request);
      setReport(nextReport);
      const nextResults = Object.fromEntries(
        nextReport.results.map((result) => [result.inputPath, result]),
      );
      setResults(nextResults);
      setCompleted(nextReport.results.length);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setIsCompressing(false);
    }
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="left-pane">
          <DropZone onPaths={handlePaths} disabled={isScanning || isCompressing} />
          <ImageList
            items={items}
            results={results}
            selectedPath={selectedPath}
            onSelect={setSelectedPath}
          />
        </div>

        <div className="right-pane">
          <CompressPanel
            options={options}
            onChange={setOptions}
            onCompress={handleCompress}
            disabled={readyItems.length === 0 || isScanning || isCompressing}
            isCompressing={isCompressing}
          />
          <ComparePreview item={selectedItem} result={selectedResult} />
        </div>
      </section>

      <footer className="status-bar">
        <ProgressBar
          completed={completed}
          total={readyItems.length}
          active={isCompressing || isScanning}
        />
        <div className="summary-strip" aria-live="polite">
          <span>{summary.processedCount} processed</span>
          <span>{summary.successCount} success</span>
          <span>{summary.skippedCount} skipped</span>
          <span>{summary.failedCount} failed</span>
          <span>{formatBytes(summary.savedBytes)} saved</span>
          <span>{summary.savedPercent.toFixed(1)}%</span>
        </div>
        {message ? <p className="status-message">{message}</p> : null}
      </footer>
    </main>
  );
}
