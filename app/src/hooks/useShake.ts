import { useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';

/**
 * Calls onShake on a firm shake. Threshold is in g (1g = gravity), so normal
 * hand movement while aiming the camera doesn't trigger it. Tune this with
 * your testers: older users may shake more gently.
 */
export function useShake(onShake: () => void, threshold = 2.2, cooldownMs = 1200) {
  const last = useRef(0);
  const cb = useRef(onShake);
  cb.current = onShake;

  useEffect(() => {
    Accelerometer.setUpdateInterval(100);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const g = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();
      if (g > threshold && now - last.current > cooldownMs) {
        last.current = now;
        cb.current();
      }
    });
    return () => sub.remove();
  }, [threshold, cooldownMs]);
}
