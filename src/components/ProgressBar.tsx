import { Progress } from "@/components/ui/progress";

interface ProgressBarProps {
  completed: number;
  total: number;
  active: boolean;
}

export function ProgressBar({ completed, total, active }: ProgressBarProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const visiblePercent = active && percent === 0 ? 8 : Math.min(100, percent);

  return (
    <div className="flex items-center gap-3" aria-label="批量进度">
      <Progress
        value={visiblePercent}
        className={active && percent === 0 ? "animate-pulse" : undefined}
      />
      <span className="w-20 text-right text-sm text-muted-foreground">
        {active
          ? completed === 0
            ? `处理中`
            : `${completed}/${total}`
          : total > 0
            ? `${percent}%`
            : "空闲"}
      </span>
    </div>
  );
}
