import { useEffect, useState } from 'react';
import { AspectRatioPreset } from '../types';

export interface AspectPresetSpec {
  id: Exclude<AspectRatioPreset, 'auto'>;
  label: string;
  width: number;
  height: number;
  ratio: number;
}

export const ASPECT_PRESETS: AspectPresetSpec[] = [
  { id: '4:3', label: '4:3 (1024×768)', width: 1024, height: 768, ratio: 4 / 3 },
  { id: '16:9', label: '16:9 (1280×720)', width: 1280, height: 720, ratio: 16 / 9 },
  { id: '19.5:9', label: '19.5:9 (1404×720)', width: 1404, height: 720, ratio: 19.5 / 9 },
  { id: '20:9', label: '20:9 (1440×720)', width: 1440, height: 720, ratio: 20 / 9 },
  { id: '21:9', label: '21:9 (1512×720)', width: 1512, height: 720, ratio: 21 / 9 },
];

export function resolveAspectPreset(
  selected: AspectRatioPreset | undefined,
  winW: number,
  winH: number
): AspectPresetSpec {
  if (selected && selected !== 'auto') {
    const found = ASPECT_PRESETS.find((p) => p.id === selected);
    if (found) return found;
  }
  const safeH = Math.max(1, winH);
  const actualRatio = Math.max(winW, safeH) / Math.min(winW, safeH);
  let best = ASPECT_PRESETS[1]; // default 16:9
  let minDiff = Infinity;
  for (const p of ASPECT_PRESETS) {
    const diff = Math.abs(p.ratio - actualRatio);
    if (diff < minDiff) {
      minDiff = diff;
      best = p;
    }
  }
  return best;
}

export interface ViewportScaleState {
  virtualW: number;
  virtualH: number;
  scale: number;
  resolvedPreset: AspectPresetSpec;
  winW: number;
  winH: number;
}

export function useViewportScale(
  aspectRatio: AspectRatioPreset | undefined,
  safeArea: boolean | undefined
): ViewportScaleState {
  const [winSize, setWinSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => {
      setWinSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const preset = resolveAspectPreset(aspectRatio, winSize.w, winSize.h);
  const useSafe = safeArea ?? true;
  // Reserve subtle horizontal safe margin for punch-hole/notch cutouts when enabled
  const padX = useSafe && winSize.w / Math.max(1, winSize.h) >= 1.85 ? 24 : 0;
  const padY = useSafe ? 4 : 0;
  const availW = Math.max(320, winSize.w - padX * 2);
  const availH = Math.max(240, winSize.h - padY * 2);
  const scale = Math.min(availW / preset.width, availH / preset.height);

  return {
    virtualW: preset.width,
    virtualH: preset.height,
    scale,
    resolvedPreset: preset,
    winW: winSize.w,
    winH: winSize.h,
  };
}
