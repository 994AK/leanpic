import { useState } from "react";
import { ChevronDown, Folder, LoaderCircle, Play, ShieldCheck } from "lucide-react";
import {
  AppPanel,
  AppPanelDescription,
  AppPanelHeader,
  AppPanelTitle,
} from "@/components/AppPanel";
import { ProgressBar } from "@/components/ProgressBar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CompressOptions, CompressPreset, CompressResult, OutputFormat } from "@/lib/types";
import { formatBytes, formatElapsed } from "@/lib/report";
import { cn } from "@/lib/utils";

interface CompressPanelProps {
  options: CompressOptions;
  disabled: boolean;
  isCompressing: boolean;
  completed: number;
  itemCount: number;
  totalBytes: number;
  outputLabel: string;
  elapsedMs: number;
  latestResult?: CompressResult | null;
  onChange: (options: CompressOptions) => void;
  onCompress: () => void;
}

const visiblePresets: Array<{
  value: CompressPreset;
  label: string;
  description: string;
}> = [
  { value: "recommended", label: "推荐", description: "均衡" },
  { value: "extreme", label: "更小", description: "体积优先" },
  { value: "lossless", label: "无损", description: "保留像素" },
];

const outputFormats: Array<{ value: OutputFormat; label: string }> = [
  { value: "original", label: "保持原格式" },
  { value: "jpg", label: "JPG" },
  { value: "png", label: "PNG" },
  { value: "webp", label: "WebP" },
  { value: "avif", label: "AVIF" },
];

const resultStatusLabels: Record<CompressResult["status"], string> = {
  success: "完成",
  skipped_larger: "已跳过",
  skipped_unsupported: "不支持",
  failed: "失败",
};

export function CompressPanel({
  options,
  disabled,
  isCompressing,
  completed,
  itemCount,
  totalBytes,
  outputLabel,
  elapsedMs,
  latestResult = null,
  onChange,
  onCompress,
}: CompressPanelProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const update = <K extends keyof CompressOptions>(key: K, value: CompressOptions[K]) => {
    onChange({ ...options, [key]: value });
  };
  const selectedPreset = visiblePresets.find((preset) => preset.value === options.preset);
  const processingLabel =
    itemCount > 1
      ? completed === 0
        ? "并行任务已启动"
        : "并行处理中"
      : "正在处理图片";
  const latestResultLabel = latestResult
    ? `最近完成：${latestResult.relativePath}（${resultStatusLabels[latestResult.status]}）`
    : "正在处理首批图片";

  return (
    <AppPanel className="shrink-0">
      <AppPanelHeader>
        <div className="min-w-0">
          <AppPanelTitle className="flex items-center gap-2">
            本地压缩
            {!isCompressing ? (
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
            ) : null}
          </AppPanelTitle>
          <AppPanelDescription>
            {itemCount} 张 · {formatBytes(totalBytes)} · {selectedPreset?.label ?? "推荐"}模式
          </AppPanelDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOptionsOpen((open) => !open)}
        >
          更多
          <ChevronDown data-icon="inline-end" />
        </Button>
      </AppPanelHeader>

      <div className="flex flex-col gap-3 p-3">
        <div className="grid items-center gap-3 xl:grid-cols-[minmax(0,1fr)_150px]">
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted-foreground">输出到</div>
              <div className="flex min-w-0 items-center gap-1.5 text-sm">
                <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{outputLabel}</span>
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:flex">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              <span>不覆盖原图</span>
            </div>
          </div>

          <Button type="button" className="w-full" onClick={onCompress} disabled={disabled}>
            {isCompressing ? (
              <LoaderCircle data-icon="inline-start" className="animate-spin" />
            ) : (
              <Play data-icon="inline-start" />
            )}
            {isCompressing ? "压缩中" : "开始压缩"}
          </Button>
        </div>

        {isCompressing ? (
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="block font-medium">{processingLabel}</span>
                <span className="block text-xs text-muted-foreground">
                  已运行 {formatElapsed(elapsedMs)}
                </span>
                <span className="block max-w-[34rem] truncate text-xs text-muted-foreground">
                  {latestResultLabel}
                </span>
              </span>
              <span className="shrink-0 text-muted-foreground">{completed} / {itemCount}</span>
            </div>
            <ProgressBar completed={completed} total={itemCount} active={isCompressing} />
          </div>
        ) : null}

        {optionsOpen ? (
          <FieldGroup className="gap-3 border-t pt-3">
            <PresetSegment
              value={options.preset}
              disabled={isCompressing}
              onChange={(preset) => update("preset", preset)}
            />

            <div className="grid gap-3 md:grid-cols-2">
              <Field>
                <FieldLabel>输出目录</FieldLabel>
                <Input
                  value={options.outputDir}
                  onChange={(event) => update("outputDir", event.target.value)}
                  placeholder="默认：compressed"
                  disabled={isCompressing}
                />
              </Field>

              <Field>
                <FieldLabel>转换格式</FieldLabel>
                <Select
                  value={options.outputFormat}
                  onValueChange={(value) => update("outputFormat", value as OutputFormat)}
                  disabled={isCompressing}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {outputFormats.map((format) => (
                        <SelectItem key={format.value} value={format.value}>
                          {format.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3 md:w-1/2">
              <Field>
                <FieldLabel>最大宽度</FieldLabel>
                <Input
                  value={options.maxWidth}
                  onChange={(event) => update("maxWidth", event.target.value)}
                  inputMode="numeric"
                  disabled={isCompressing}
                />
              </Field>
              <Field>
                <FieldLabel>最大高度</FieldLabel>
                <Input
                  value={options.maxHeight}
                  onChange={(event) => update("maxHeight", event.target.value)}
                  inputMode="numeric"
                  disabled={isCompressing}
                />
              </Field>
            </div>

            <FieldSet className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              <OptionCheckbox
                id="preserve-structure"
                checked={options.preserveStructure}
                disabled={isCompressing}
                title="保留目录"
                description="批量文件夹"
                onCheckedChange={(checked) => update("preserveStructure", checked)}
              />
              <OptionCheckbox
                id="keep-metadata"
                checked={options.keepMetadata}
                disabled={isCompressing}
                title="保留 metadata"
                description="关闭会移除 EXIF"
                onCheckedChange={(checked) => update("keepMetadata", checked)}
              />
              <OptionCheckbox
                id="keep-icc"
                checked={options.keepIccProfile}
                disabled={isCompressing}
                title="保留 ICC"
                description="色彩更稳妥"
                onCheckedChange={(checked) => update("keepIccProfile", checked)}
              />
              <OptionCheckbox
                id="allow-larger"
                checked={options.allowLarger}
                disabled={isCompressing}
                title="允许变大"
                description="默认跳过"
                onCheckedChange={(checked) => update("allowLarger", checked)}
              />
              <OptionCheckbox
                id="overwrite"
                checked={options.overwrite}
                disabled={isCompressing}
                title="覆盖输出"
                description="不覆盖原图"
                onCheckedChange={(checked) => update("overwrite", checked)}
              />
            </FieldSet>
          </FieldGroup>
        ) : null}
      </div>
    </AppPanel>
  );
}

interface PresetSegmentProps {
  value: CompressPreset;
  disabled: boolean;
  onChange: (value: CompressPreset) => void;
}

function PresetSegment({ value, disabled, onChange }: PresetSegmentProps) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-medium text-muted-foreground">模式</div>
      <div className="segmented-control">
        {visiblePresets.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={cn("segmented-option", disabled && "cursor-not-allowed opacity-60")}
            data-selected={value === preset.value}
            aria-pressed={value === preset.value}
            disabled={disabled}
            onClick={() => onChange(preset.value)}
          >
            <strong>{preset.label}</strong>
            <span>{preset.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface OptionCheckboxProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function OptionCheckbox({
  id,
  title,
  description,
  checked,
  disabled,
  onCheckedChange,
}: OptionCheckboxProps) {
  return (
    <Field
      orientation="horizontal"
      className="rounded-md border px-2 py-1.5"
      data-disabled={disabled}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{title}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>
    </Field>
  );
}
