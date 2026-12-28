import posthog from 'posthog-js'

const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN
const host = import.meta.env.VITE_POSTHOG_HOST

if (token && host) {
  posthog.init(token, { api_host: host, defaults: '2026-08-30', capture_exceptions: true, tracing_headers: [window.location.hostname], logs: { serviceName: 'lumora-web', environment: import.meta.env.MODE } })
} else if (import.meta.env.DEV) {
  const missing = token ? 'VITE_POSTHOG_HOST' : 'VITE_POSTHOG_PROJECT_TOKEN'
  // Raised as an unhandled rejection so it is loud without tripping the startup error screen.
  void Promise.reject(new Error(`${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`))
}
