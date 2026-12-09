import { useEffect, useState } from 'react';
import { AspectRatioPreset } from '../types';

export interface AspectPresetSpec {
  id: Exclude<AspectRatioPreset, 'auto'>;
  label: string;
  width: number;
  height: number;
  ratio: number;
}

// 440px base virtual height delivers ~1:1 native mobile ergonomics (>= 6.0mm touch targets & >= 11dp text on 6.5" phones)
export const ASPECT_PRESETS: AspectPresetSpec[] = [
  { id: '4:3', label: '4:3 (640×480)', width: 640, height: 480, ratio: 4 / 3 },
  { id: '16:9', label: '16:9 (782×440)', width: 782, height: 440, ratio: 16 / 9 },
  { id: '19.5:9', label: '19.5:9 (954×440)', width: 954, height: 440, ratio: 19.5 / 9 },
  { id: '20:9', label: '20:9 (978×440)', width: 978, height: 440, ratio: 20 / 9 },
  { id: '21:9', label: '21:9 (1026×440)', width: 1026, height: 440, ratio: 21 / 9 },
];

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

  if (!aspectRatio || aspectRatio === 'auto') {
    const virtualH = 440;
    const exactW = Math.round(virtualH * (availW / availH));
    const virtualW = Math.max(720, Math.min(1080, exactW));
    const scale = Math.min(availW / virtualW, availH / virtualH);
    const ratioNum = (virtualW / virtualH).toFixed(2);
    return {
      virtualW,
      virtualH,
      scale,
      resolvedLabel: `Auto (${virtualW}×${virtualH} • ${ratioNum}:1)`,
      winW: winSize.w,
      winH: winSize.h,
    };
  }

  const preset = ASPECT_PRESETS.find((p) => p.id === aspectRatio) || ASPECT_PRESETS[1];
  const scale = Math.min(availW / preset.width, availH / preset.height);

  return {
    virtualW: preset.width,
    virtualH: preset.height,
    scale,
    resolvedLabel: preset.label,
    winW: winSize.w,
    winH: winSize.h,
  };
}
