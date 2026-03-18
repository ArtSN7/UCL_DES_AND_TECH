import { Zap } from 'lucide-react';

interface BoringStreakBadgeProps {
  streak: number;
  multiplier: number;
}

const BoringStreakBadge = ({ streak, multiplier }: BoringStreakBadgeProps) => {
  return (
    <div className="glass-card flex items-center gap-3 px-4 py-3">
      <Zap className={`h-4 w-4 ${streak > 0 ? 'text-warning fill-warning' : 'text-muted-foreground'}`} />
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-foreground">
          {streak} day{streak !== 1 ? 's' : ''}
        </span>
        <span className="text-xs font-mono text-muted-foreground">
          ×{multiplier.toFixed(2)}
        </span>
      </div>
    </div>
  );
};

export default BoringStreakBadge;
