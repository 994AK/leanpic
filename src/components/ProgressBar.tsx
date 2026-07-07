interface ProgressBarProps {
  completed: number;
  total: number;
  active: boolean;
}

export function ProgressBar({ completed, total, active }: ProgressBarProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="progress-wrap" aria-label="Batch progress">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <span>
        {active ? `${completed}/${total}` : total > 0 ? `${percent}%` : "Idle"}
      </span>
    </div>
  );
}
