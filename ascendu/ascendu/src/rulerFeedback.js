import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { createSoundEffects } from './soundEffects.js';

export function useRulerFeedback(preferences) {
  const [feedback] = useState(() => {
    const sound = createSoundEffects();
    let lastHaptic = -Infinity;
    return {
      start: sound.unlock,
      tick() {
        sound.tick();
        const now = performance.now();
        if (now - lastHaptic < 60) return;
        lastHaptic = now;
        if (Capacitor.isNativePlatform()) {
          void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
        } else {
          navigator.vibrate?.(5);
        }
      },
      configure: sound.configure,
      close: sound.close,
    };
  });
  useEffect(() => { feedback.configure(preferences); }, [feedback, preferences]);
  useEffect(() => () => feedback.close(), [feedback]);
  return feedback;
}
