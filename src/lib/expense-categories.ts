import { Droplets, Home, Receipt, Wifi, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const expenseCategories: Record<string, { label: string; tn: string; icon: LucideIcon }> = {
  electricity: { label: 'Électricité', tn: 'الضوّ', icon: Zap },
  water: { label: 'Eau', tn: 'الماء', icon: Droplets },
  internet: { label: 'Internet', tn: 'الإنترنت', icon: Wifi },
  rent: { label: 'Loyer', tn: 'الكراء', icon: Home },
  other: { label: 'Autre', tn: 'مصروف آخر', icon: Receipt },
};
