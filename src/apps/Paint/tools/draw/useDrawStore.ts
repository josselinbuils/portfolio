import { create } from 'zustand/react';

type DrawState = {
  isFilled: boolean;
  isRegular: boolean; // as wide as high
  lineWidth: number;
};

export const useDrawStore = create<DrawState>(() => ({
  isFilled: false,
  isRegular: false,
  lineWidth: 3,
}));
