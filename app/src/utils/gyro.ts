let cleanupDesktopListeners: (() => void) | null = null;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function updateRootGyroVars(nx: number, ny: number) {
  const x = clamp(nx, -1, 1);
  const y = clamp(ny, -1, 1);
  const root = document.documentElement;
  const pctX = (50 + x * 48).toFixed(1);
  const pctY = (50 + y * 48).toFixed(1);
  const angle = (115 + x * 42 + y * 18).toFixed(1);
  const rx = (-y * 9).toFixed(2);
  const ry = (x * 11).toFixed(2);
  const mag = Math.min(1, Math.hypot(x, y));
  const glint = (0.28 + mag * 0.65).toFixed(2);

  root.style.setProperty('--gyro-fx', pctX);
  root.style.setProperty('--gyro-fy', pctY);
  root.style.setProperty('--gyro-x', `${pctX}%`);
  root.style.setProperty('--gyro-y', `${pctY}%`);
  root.style.setProperty('--gyro-angle', `${angle}deg`);
  root.style.setProperty('--gyro-rx', `${rx}deg`);
  root.style.setProperty('--gyro-ry', `${ry}deg`);
  root.style.setProperty('--gyro-glint', glint);
}

function resetRootGyroVars() {
  const root = document.documentElement;
  root.style.removeProperty('--gyro-fx');
  root.style.removeProperty('--gyro-fy');
  root.style.removeProperty('--gyro-x');
  root.style.removeProperty('--gyro-y');
  root.style.removeProperty('--gyro-angle');
  root.style.removeProperty('--gyro-rx');
  root.style.removeProperty('--gyro-ry');
  root.style.removeProperty('--gyro-glint');
}

export function applyGyroFoilSetting(enabled: boolean) {
  const root = document.documentElement;

  if (cleanupDesktopListeners) {
    cleanupDesktopListeners();
    cleanupDesktopListeners = null;
  }

  if (!enabled) {
    root.classList.remove('gyro-foil-on');
    window.__onGoatGyro = undefined;
    resetRootGyroVars();
    window.goatAPI?.setGyroEnabled?.(false);
    return;
  }

  root.classList.add('gyro-foil-on');
  updateRootGyroVars(0, 0);
  window.__onGoatGyro = (nx: number, ny: number) => {
    updateRootGyroVars(nx, ny);
  };
  window.goatAPI?.setGyroEnabled?.(true);

  // Desktop / browser fallback when Android native sensor bridge is not present
  if (!window.AndroidGoatBridge) {
    let baseBeta: number | null = null;
    let baseGamma: number | null = null;

    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.beta == null || ev.gamma == null) return;
      if (baseBeta === null || baseGamma === null) {
        baseBeta = ev.beta;
        baseGamma = ev.gamma;
      } else {
        baseBeta += (ev.beta - baseBeta) * 0.01;
        baseGamma += (ev.gamma - baseGamma) * 0.01;
      }
      const nx = clamp((ev.gamma - baseGamma) / 35, -1, 1);
      const ny = clamp((ev.beta - baseBeta) / 35, -1, 1);
      updateRootGyroVars(nx, ny);
    };

    const onPointerMove = (ev: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const nx = clamp((ev.clientX / w - 0.5) * 2, -1, 1);
      const ny = clamp((ev.clientY / h - 0.5) * 2, -1, 1);
      updateRootGyroVars(nx, ny);
    };

    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    cleanupDesktopListeners = () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }
}
