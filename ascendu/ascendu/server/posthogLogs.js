// PostHog Logs for the serverless API. Only the lines passed to `sendLog` are exported.
import { PostHog } from 'posthog-node';

const FLUSH_TIMEOUT_MS = 1000;
const token = process.env.VITE_POSTHOG_PROJECT_TOKEN;
const host = process.env.VITE_POSTHOG_HOST;
let client = null;

if (token && host) {
  client = new PostHog(token, {
    host,
    requestTimeout: FLUSH_TIMEOUT_MS,
    fetchRetryCount: 0,
    logs: { serviceName: 'lumora-api', environment: process.env.VERCEL_ENV || 'development' },
  });
} else if (process.env.NODE_ENV !== 'production' && process.env.VERCEL_ENV !== 'production') {
  const missing = token ? 'VITE_POSTHOG_HOST' : 'VITE_POSTHOG_PROJECT_TOKEN';
  console.warn(`${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`);
}

// Call after the response has been sent. A serverless instance can freeze once the
// handler returns, so wait briefly for delivery. Failures never reach the caller.
export async function sendLog(level, body, attributes) {
  if (!client) return;
  let timer;
  try {
    client.logger[level](body, attributes);
    await Promise.race([client.flush(), new Promise(resolve => { timer = setTimeout(resolve, FLUSH_TIMEOUT_MS); })]);
  } catch {
    // Logging must not affect the request.
  } finally {
    clearTimeout(timer);
  }
}
