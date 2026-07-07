import { CompressOptions, CompressPreset, OutputFormat } from "../lib/types";

interface CompressPanelProps {
  options: CompressOptions;
  disabled: boolean;
  isCompressing: boolean;
  onChange: (options: CompressOptions) => void;
  onCompress: () => void;
}

const presets: CompressPreset[] = ["lossless", "recommended", "extreme", "web", "social"];
const outputFormats: OutputFormat[] = ["original", "jpg", "png", "webp", "avif"];

export function CompressPanel({
  options,
  disabled,
  isCompressing,
  onChange,
  onCompress,
}: CompressPanelProps) {
  const update = <K extends keyof CompressOptions>(key: K, value: CompressOptions[K]) => {
    onChange({ ...options, [key]: value });
  };

  return (
    <section className="panel controls-panel">
      <div className="panel-title">
        <h2>Compression</h2>
        <button type="button" onClick={onCompress} disabled={disabled}>
          {isCompressing ? "Processing" : "Start"}
        </button>
      </div>

      <label>
        Preset
        <select value={options.preset} onChange={(event) => update("preset", event.target.value as CompressPreset)}>
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>
      </label>

      <label>
        Output format
        <select
          value={options.outputFormat}
          onChange={(event) => update("outputFormat", event.target.value as OutputFormat)}
        >
          {outputFormats.map((format) => (
            <option key={format} value={format}>
              {format}
            </option>
          ))}
        </select>
      </label>

      <label>
        Output directory
        <input
          value={options.outputDir}
          onChange={(event) => update("outputDir", event.target.value)}
          placeholder="Default: compressed"
        />
      </label>

      <div className="field-grid">
        <label>
          Max width
          <input value={options.maxWidth} onChange={(event) => update("maxWidth", event.target.value)} inputMode="numeric" />
        </label>
        <label>
          Max height
          <input value={options.maxHeight} onChange={(event) => update("maxHeight", event.target.value)} inputMode="numeric" />
        </label>
      </div>

      <div className="field-grid four">
        <label>
          Crop X
          <input value={options.cropX} onChange={(event) => update("cropX", event.target.value)} inputMode="numeric" />
        </label>
        <label>
          Crop Y
          <input value={options.cropY} onChange={(event) => update("cropY", event.target.value)} inputMode="numeric" />
        </label>
        <label>
          W
          <input value={options.cropWidth} onChange={(event) => update("cropWidth", event.target.value)} inputMode="numeric" />
        </label>
        <label>
          H
          <input value={options.cropHeight} onChange={(event) => update("cropHeight", event.target.value)} inputMode="numeric" />
        </label>
      </div>

      <div className="checks">
        <label>
          <input
            type="checkbox"
            checked={options.preserveStructure}
            onChange={(event) => update("preserveStructure", event.target.checked)}
          />
          Preserve folders
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.keepMetadata}
            onChange={(event) => update("keepMetadata", event.target.checked)}
          />
          Keep metadata
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.keepIccProfile}
            onChange={(event) => update("keepIccProfile", event.target.checked)}
          />
          Keep ICC
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.allowLarger}
            onChange={(event) => update("allowLarger", event.target.checked)}
          />
          Allow larger output
        </label>
      </div>
    </section>
  );
}
