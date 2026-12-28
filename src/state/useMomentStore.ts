import { create } from 'zustand';

import type { PartnerChange } from '@/components/LevelUpOverlay';

interface MomentState {
  /** A level-up or an evolution waiting to be shown. */
  moment: PartnerChange | null;
  show: (moment: PartnerChange) => void;
  close: () => void;
}

export const useMomentStore = create<MomentState>((set) => ({
  moment: null,
  show: (moment) => set({ moment }),
  close: () => set({ moment: null }),
}));
