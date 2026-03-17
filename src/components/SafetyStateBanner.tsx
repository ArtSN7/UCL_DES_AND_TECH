import { ShieldCheck, AlertTriangle, ShieldAlert } from 'lucide-react';
import type { SafetyState } from '@/lib/types';

interface SafetyStateBannerProps {
  state: SafetyState;
}

const config: Record<SafetyState, { icon: typeof ShieldCheck; label: string; desc: string; color: string }> = {
  GREEN: {
    icon: ShieldCheck,
    label: 'On Track',
    desc: 'Spending within budget.',
    color: 'text-success',
  },
  YELLOW: {
    icon: AlertTriangle,
    label: 'Caution',
    desc: 'Approaching limits.',
    color: 'text-warning',
  },
  LOCKED_RISK: {
    icon: ShieldAlert,
    label: 'At Risk',
    desc: 'Spending exceeds safe limits.',
    color: 'text-destructive',
  },
};

const SafetyStateBanner = ({ state }: SafetyStateBannerProps) => {
  const c = config[state];
  const Icon = c.icon;

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-muted/50">
      <Icon className={`h-4 w-4 shrink-0 ${c.color}`} />
      <div className="flex items-center gap-2">
        <span className={`text-sm font-medium ${c.color}`}>{c.label}</span>
        <span className="text-xs text-muted-foreground">{c.desc}</span>
      </div>
    </div>
  );
};

export default SafetyStateBanner;
