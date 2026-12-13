export function nativeTimerState({ sessionId, running, paused, elapsed, limit, phase }, now = Date.now()) {
  if (!sessionId || !running) return null;
  const passed = Math.max(0, elapsed);
  const remaining = Number.isFinite(limit) ? Math.max(0, limit - passed) : null;
  return {
    sessionId,
    phase,
    paused,
    elapsed: passed,
    remaining,
    startedAt: now - passed * 1000,
    endsAt: !paused && remaining > 0 ? now + remaining * 1000 : null,
  };
}
