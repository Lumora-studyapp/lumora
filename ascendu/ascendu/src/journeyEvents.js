import { config } from './analytics.js';
import { Capacitor } from '@capacitor/core';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from './firebase.js';

const key = 'lumora.journey.v2';
const enabled = import.meta.env.VITE_LUMORA_APP_STORE_RELEASE !== 'true' && !config && import.meta.env.VITE_LUMORA_FUNNEL === 'true';
const read = () => JSON.parse(localStorage.getItem(key) || 'null');
export function clearJourney() {
  try {
    localStorage.removeItem(key);
  } catch {}
}
export function bindJourney(owner) {
  try {
    const row = read();
    if (row && !row.owner) localStorage.setItem(key, JSON.stringify({ ...row, owner }));
  } catch {}
}
let sending = false;
async function flush() {
  if (sending || !navigator.onLine) return;
  sending = true;
  try {
    const row = read();
    if (!row) return;
    if (row.created < Date.now() - 30 * 86400000) {
      clearJourney();
      return;
    }
    if (!row.pending.length) return;
    await httpsCallable(
      functions,
      'recordJourney',
    )({ id: row.id, platform: Capacitor.getPlatform(), build: 'setup-v2', events: row.pending });
    const latest = read();
    if (latest?.id === row.id) {
      latest.pending = latest.pending.filter((event) => !row.pending.includes(event));
      localStorage.setItem(key, JSON.stringify(latest));
      if (latest.pending.length) setTimeout(flush, 500);
    }
  } catch {
    /* Keep the bounded batch for the next launch or connectivity change. */
  } finally {
    sending = false;
  }
}
let timer;
export function track(event, stage) {
  if (!enabled) return;
  try {
    let row = read();
    if (row && row.created < Date.now() - 30 * 86400000) {
      clearJourney();
      row = null;
    }
    if (!row && event === 'stage')
      row = { id: crypto.randomUUID(), created: Date.now(), seen: [], pending: [] };
    if (!row || (row.owner && row.owner !== auth.currentUser?.uid)) return;
    if (!row.owner && auth.currentUser && !['stage', 'complete'].includes(event)) return;
    const code = event === 'stage' ? 'step' + stage : event;
    if (row.seen.includes(code)) return;
    row.seen.push(code);
    row.pending.push(code);
    localStorage.setItem(key, JSON.stringify(row));
    clearTimeout(timer);
    timer = setTimeout(flush, 1000);
  } catch {
    /* Analytics cannot block onboarding. */
  }
}
if (enabled) {
  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void flush();
  });
  void flush();
}
