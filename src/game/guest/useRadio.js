import { useCallback, useEffect, useRef, useState } from 'react';

// One caption slot with a cooldown, so Dispatch can never spam the screen or
// talk over itself. The caption clears on a timer and on unmount.
export default function useRadio({ cooldownMs = 9000, holdMs = 4200 } = {}) {
  const [cue, setCue] = useState(null);
  const last = useRef(0);
  const timer = useRef(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setCue(null);
  }, []);

  const say = useCallback((text, { force = false, tone = 'radio' } = {}) => {
    if (!text) return false;
    const now = Date.now();
    if (!force && now - last.current < cooldownMs) return false;
    last.current = now;
    setCue({ text, tone, id: now });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCue(null), holdMs);
    return true;
  }, [cooldownMs, holdMs]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { cue, say, clear };
}