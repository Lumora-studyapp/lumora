export const LUMORA_PUBLIC_ORIGIN = 'https://lumora-omega-brown.vercel.app';

export function publicOrigin(native, configured = import.meta.env?.VITE_LUMORA_PUBLIC_URL) {
  if (!configured?.trim()) return native ? LUMORA_PUBLIC_ORIGIN : '';
  try {
    const url = new URL(configured.trim());
    if (url.protocol === 'https:' && !url.username && !url.password) return url.origin;
  } catch { /* Reject invalid configured origins. */ }
  return '';
}
