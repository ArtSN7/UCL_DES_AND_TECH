import { CircleDot, Wallet } from 'lucide-react';

interface TopStatsBarProps {
  availableTokens: number;
  moneyLeft: number;
}

const TopStatsBar = ({ availableTokens, moneyLeft }: TopStatsBarProps) => {
  return (
    <div className="flex items-center justify-between px-6 py-2">
      <div className="flex items-center gap-2.5">
        <CircleDot className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold font-mono text-primary">{availableTokens.toFixed(1)}</span>
        <span className="text-xs text-muted-foreground">tokens</span>
      </div>
      <div className="flex items-center gap-2.5">
        <Wallet className="h-4 w-4 text-success" />
        <span className="text-sm font-semibold font-mono text-success">£{moneyLeft.toFixed(0)}</span>
        <span className="text-xs text-muted-foreground">left</span>
      </div>
    </div>
  );
};

export default TopStatsBar;
