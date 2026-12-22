import { useEffect, useState } from 'react';
import type { AspectRatioPreset } from '../types';

export interface AspectPresetSpec {
  id: Exclude<AspectRatioPreset, 'auto'>;
  label: string;
  width: number;
  height: number;
  ratio: number;
}

// The lobby is laid out for these five canvases only. 440px of virtual height gives ~1:1 mobile ergonomics
// (>= 6.0mm touch targets & >= 11dp text on 6.5" phones); narrower shapes get a taller canvas, never less than 880 wide.
export const ASPECT_PRESETS: AspectPresetSpec[] = [
  { id: '4:3', label: '4:3 (880×660)', width: 880, height: 660, ratio: 4 / 3 },
  { id: '16:9', label: '16:9 (880×495)', width: 880, height: 495, ratio: 16 / 9 },
  { id: '19.5:9', label: '19.5:9 (954×440)', width: 954, height: 440, ratio: 19.5 / 9 },
  { id: '20:9', label: '20:9 (978×440)', width: 978, height: 440, ratio: 20 / 9 },
  { id: '21:9', label: '21:9 (1026×440)', width: 1026, height: 440, ratio: 21 / 9 },
];

/** The canvas that leaves the smallest black bars on a screen: any other shape is only scaled, never laid out again. */
export function closestPreset(w: number, h: number): AspectPresetSpec {
  const filled = (p: AspectPresetSpec) => {
    const scale = Math.min(w / p.width, h / p.height);
    return (p.width * scale * p.height * scale) / (w * h);
  };
  return ASPECT_PRESETS.reduce((best, p) => (filled(p) > filled(best) ? p : best));
}

export interface ViewportScaleState {
  virtualW: number;
  virtualH: number;
  scale: number;
  resolvedLabel: string;
  winW: number;
  winH: number;
}

export function useViewportScale(
  aspectRatio: AspectRatioPreset | undefined,
  safeArea: boolean | undefined
): ViewportScaleState {
  const [winSize, setWinSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 978,
    h: typeof window !== 'undefined' ? window.innerHeight : 440,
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

  const useSafe = safeArea ?? true;
  const rawRatio = winSize.w / Math.max(1, winSize.h);
  const padX = useSafe && rawRatio >= 1.95 ? 8 : 0;
  const padY = 0;
  const availW = Math.max(320, winSize.w - padX * 2);
  const availH = Math.max(240, winSize.h - padY * 2);

  const auto = !aspectRatio || aspectRatio === 'auto';
  const preset = (!auto && ASPECT_PRESETS.find((p) => p.id === aspectRatio)) || closestPreset(availW, availH);
  const scale = Math.min(availW / preset.width, availH / preset.height);

  return {
    virtualW: preset.width,
    virtualH: preset.height,
    scale,
    resolvedLabel: auto ? `Auto → ${preset.label}` : preset.label,
    winW: winSize.w,
    winH: winSize.h,
  };
}
