import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderOpen } from "lucide-react";
import {
  AppPanel,
  AppPanelDescription,
  AppPanelHeader,
  AppPanelTitle,
} from "@/components/AppPanel";
import { ComparePreview } from "@/components/ComparePreview";
import { CompressPanel } from "@/components/CompressPanel";
import { DropZone } from "@/components/DropZone";
import { ImageList } from "@/components/ImageList";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildRequest,
  compressImages,
  listenProgress,
  openOutputFolder,
  scanPaths,
} from "@/lib/tauri";
import type {
  ActiveBatch,
  CompressOptions,
  CompressReport,
  CompressResult,
  ImageItem,
  ProgressPayload,
} from "@/lib/types";
import { formatBytes, summarizeResults } from "@/lib/report";
import {
  appendScannedItems,
  createActiveBatch,
  mergeProgressResult,
  reconcileReportResults,
  removeImageItem,
  updateActiveBatchProgress,
} from "@/lib/item-state";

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

type AppState = "empty" | "ready" | "processing" | "done";

function StatusMessage({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <p className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  );
}

export default function App() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [results, setResults] = useState<Record<string, CompressResult>>({});
  const [options, setOptions] = useState<CompressOptions>(defaultOptions);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [report, setReport] = useState<CompressReport | null>(null);
  const [activeBatch, setActiveBatch] = useState<ActiveBatch | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<string | null>(null);

  const readyItems = useMemo(
    () => items.filter((item) => item.status === "ready"),
    [items],
  );
  const appState: AppState =
    items.length === 0
      ? "empty"
      : isCompressing
        ? "processing"
        : report
          ? "done"
          : "ready";

  useEffect(() => {
    const unsubscribe = listenProgress((payload: ProgressPayload) => {
      setCompleted(payload.completed);
      setResults((current) => mergeProgressResult(current, payload));
      setActiveBatch((current) => updateActiveBatchProgress(current, payload));
    });

    return () => {
      unsubscribe.then((dispose) => dispose());
    };
  }, []);

  const activeBatchStartedAt = activeBatch?.startedAt ?? null;

  useEffect(() => {
    if (activeBatchStartedAt === null) return;

    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [activeBatchStartedAt]);

  const selectedResult = selectedPath ? results[selectedPath] : undefined;
  const selectedItem = selectedPath
    ? items.find((item) => item.inputPath === selectedPath)
    : undefined;
  const summary = useMemo(() => {
    if (report) return report.totals;
    return summarizeResults(Object.values(results));
  }, [report, results]);
  const totalInputBytes = useMemo(
    () => readyItems.reduce((sum, item) => sum + item.inputBytes, 0),
    [readyItems],
  );
  const outputLabel = options.outputDir.trim() || "compressed/";
  const handlePaths = useCallback(async (paths: string[]) => {
    if (paths.length === 0 || isCompressing) return;
    setIsScanning(true);
    setMessage(null);
    try {
      const scanned = await scanPaths(paths);
      const next = appendScannedItems(items, scanned, selectedPath);
      setItems(next.items);
      setSelectedPath(next.selectedPath);
      if (next.addedCount > 0) {
        setResults({});
        setReport(null);
        setActiveBatch(null);
        setCompleted(0);
      }
    } catch (error) {
      setMessage(String(error));
    } finally {
      setIsScanning(false);
    }
  }, [isCompressing, items, selectedPath]);

  const handleRemoveItem = useCallback(
    (path: string) => {
      if (isCompressing) return;
      const next = removeImageItem(items, selectedPath, path);
      if (!next.removed) return;
      setItems(next.items);
      setSelectedPath(next.selectedPath);
      setResults({});
      setReport(null);
      setCompleted(0);
      setMessage(null);
    },
    [isCompressing, items, selectedPath],
  );

  async function handleCompress() {
    if (readyItems.length === 0 || isCompressing) return;

    setIsCompressing(true);
    setMessage(null);
    setReport(null);
    setResults({});
    setCompleted(0);

    try {
      const inputPaths = readyItems.map((item) => item.inputPath);
      const request = buildRequest(inputPaths, options);
      setActiveBatch(createActiveBatch(inputPaths, request));
      const nextReport = await compressImages(request);
      setReport(nextReport);
      setResults(reconcileReportResults(nextReport));
      setCompleted(nextReport.results.length);
    } catch (error) {
      setMessage(String(error));
    } finally {
      setActiveBatch(null);
      setIsCompressing(false);
    }
  }

  async function handleOpenOutputFolder() {
    if (!report) return;
    try {
      await openOutputFolder(report.outputDir);
    } catch (error) {
      setMessage(String(error));
    }
  }

  function handleCompressMore() {
    setItems([]);
    setResults({});
    setReport(null);
    setActiveBatch(null);
    setSelectedPath(null);
    setCompleted(0);
    setMessage(null);
  }

  if (appState === "empty") {
    return (
      <main className="app-empty-shell">
        <div className="flex w-full max-w-3xl flex-col gap-3">
          <DropZone
            variant="hero"
            onPaths={handlePaths}
            disabled={isScanning || isCompressing}
          />
          <StatusMessage message={message} />
        </div>
      </main>
    );
  }

  return (
    <main className="app-workspace">
      <AppPanel>
        <AppPanelHeader>
          <div className="min-w-0">
            <AppPanelTitle>图片</AppPanelTitle>
            <AppPanelDescription>
              {readyItems.length} 张可处理 · {formatBytes(totalInputBytes)}
            </AppPanelDescription>
          </div>
          <DropZone
            variant="compact"
            onPaths={handlePaths}
            disabled={isScanning || isCompressing}
          />
        </AppPanelHeader>
        <div className="min-h-0 flex-1 overflow-hidden">
          <ImageList
            items={items}
            results={results}
            selectedPath={selectedPath}
            onSelect={setSelectedPath}
            onRemove={handleRemoveItem}
            removeDisabled={isScanning || isCompressing}
            activeBatch={activeBatch}
          />
        </div>
      </AppPanel>

      <section className="app-main">
        {appState === "done" ? (
          <>
            <Card size="sm" className="shrink-0">
              <CardHeader>
                <CardTitle>压缩完成</CardTitle>
                <CardDescription>
                  已处理 {summary.processedCount} 张，节省{" "}
                  {formatBytes(summary.savedBytes)}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="rounded-md border bg-muted/40 px-3 py-2">
                  <div className="text-lg font-medium">
                    {formatBytes(summary.inputBytes)} →{" "}
                    {formatBytes(summary.outputBytes)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    体积减少 {summary.savedPercent.toFixed(1)}%
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={handleOpenOutputFolder}>
                    <FolderOpen data-icon="inline-start" />
                    打开输出文件夹
                  </Button>
                  <Button variant="outline" onClick={handleCompressMore}>
                    继续压缩
                  </Button>
                </div>
              </CardContent>
            </Card>
            <ComparePreview item={selectedItem} result={selectedResult} />
          </>
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-3">
              <CompressPanel
                options={options}
                onChange={setOptions}
                onCompress={handleCompress}
                disabled={readyItems.length === 0 || isScanning || isCompressing}
                isCompressing={isCompressing}
                completed={activeBatch?.completed ?? completed}
                itemCount={activeBatch?.total ?? readyItems.length}
                totalBytes={totalInputBytes}
                outputLabel={outputLabel}
                elapsedMs={activeBatch ? now - activeBatch.startedAt : 0}
                latestResult={activeBatch?.latestResult ?? null}
              />
            </div>
            <div className="min-h-0">
              <ComparePreview item={selectedItem} result={selectedResult} />
            </div>
          </>
        )}
        <StatusMessage message={message} />
      </section>
    </main>
  );
}
