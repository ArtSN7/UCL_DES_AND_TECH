import { motion } from 'framer-motion';

interface TokenRingChestProps {
  weeklyTokensEarned: number;
  weeklyCap: number;
}

const TokenRingChest = ({ weeklyTokensEarned, weeklyCap }: TokenRingChestProps) => {
  const ratio = weeklyCap > 0 ? Math.min(1, weeklyTokensEarned / weeklyCap) : 0;
  const circumference = 2 * Math.PI * 80;
  const strokeDashoffset = circumference * (1 - ratio);

  const getLabel = () => {
    if (ratio >= 0.9) return 'Cap Reached';
    if (ratio >= 0.66) return 'Earning Well';
    if (ratio >= 0.33) return 'Room to Earn';
    return 'Fresh Week';
  };

  return (
    <div className="flex flex-col items-center gap-2 py-6 px-6">
      <div className="relative w-44 h-44">
        <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
          <circle
            cx="100" cy="100" r="80"
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth="6"
          />
          <motion.circle
            cx="100" cy="100" r="80"
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold font-mono text-foreground tracking-tight">
            {weeklyTokensEarned.toFixed(1)}
          </span>
          <span className="text-xs text-muted-foreground mt-1">
            of {weeklyCap.toFixed(1)} cap
          </span>
        </div>
      </div>
      <span className="text-xs font-medium text-muted-foreground tracking-wide uppercase">
        {getLabel()}
      </span>

      {ratio === 0 && (
        <p className="text-xs text-muted-foreground text-center max-w-[240px] mt-1">
          No tokens earned this week yet. Log necessities to earn.
        </p>
      )}
    </div>
  );
};

export default TokenRingChest;
