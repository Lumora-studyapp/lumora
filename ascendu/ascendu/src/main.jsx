import './emoji-font.css'
import './mobile-layout.css'
import './posthog.js'
import posthog from 'posthog-js'
import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { getStudyWeek, getStudyWeekKey } from './studyWeek.js'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebase.js'
import { finishLocalDeletion, isDeletionPage, readPendingDeletion, watchDeletionLock } from './accountDeletion.js'
import AccountDeletion from './AccountDeletion.jsx'
import privacyPolicy from './privacyPolicy.html?raw'
import { CommunityRules } from './LaunchSafety.jsx'

posthog.logger.info('app started', { native: Boolean(window.Capacitor?.isNativePlatform?.()) })

// Every sign-in, restored session and sign-out passes through Firebase Auth.
// `__loaded` is false when PostHog is not configured.
onAuthStateChanged(auth, user => {
  if (!posthog.__loaded) return
  // Reset only when leaving an identified user, so anonymous history is kept.
  if (posthog.get_property('$user_state') === 'identified' && posthog.get_distinct_id() !== user?.uid) posthog.reset()
  if (user) posthog.identify(user.uid)
})

function LumoraRoot({ deletionOpen }) {
  const [weekRolloverToken, setWeekRolloverToken] = useState(() => getStudyWeekKey())

  useEffect(() => {
    if (deletionOpen) return
    let stopLockWatch
    let signingOut = false
    const stopAuthWatch = onAuthStateChanged(auth, user => {
      stopLockWatch?.()
      if (!user) return
      stopLockWatch = watchDeletionLock(user, () => {
        if (signingOut) return
        signingOut = true
        void finishLocalDeletion(readPendingDeletion(user.uid)).catch(() => {})
      })
    })
    return () => { stopLockWatch?.(); stopAuthWatch() }
  }, [deletionOpen])

  useEffect(() => {
    let timeoutId
    const refreshWeek = () => {
      const nextWeek = getStudyWeekKey()
      setWeekRolloverToken(currentWeek => currentWeek === nextWeek ? currentWeek : nextWeek)
    }
    const scheduleRollover = () => {
      refreshWeek()
      window.clearTimeout(timeoutId)
      const delay = Math.max(50, getStudyWeek().endExclusive.getTime() - Date.now() + 25)
      timeoutId = window.setTimeout(scheduleRollover, delay)
    }
    const onResume = () => {
      if (!document.hidden) scheduleRollover()
    }

    scheduleRollover()
    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('focus', scheduleRollover)
    window.addEventListener('pageshow', scheduleRollover)

    return () => {
      window.clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('focus', scheduleRollover)
      window.removeEventListener('pageshow', scheduleRollover)
    }
  }, [])

  return <App weekRolloverToken={weekRolloverToken} />
}

function Route() {
  const [deletionOpen, setDeletionOpen] = useState(() => isDeletionPage(window.location))
  const [appStarted] = useState(() => !deletionOpen)

  useEffect(() => {
    const handleNavigation = () => setDeletionOpen(isDeletionPage(window.location))
    window.addEventListener('popstate', handleNavigation)
    return () => window.removeEventListener('popstate', handleNavigation)
  }, [])
  if (/^\/community-rules\/?$/.test(window.location.pathname) || new URLSearchParams(window.location.search).has('community-rules')) return <CommunityRules />
  if (/^\/privacy(?:-policy)?\/?$/.test(window.location.pathname) || new URLSearchParams(window.location.search).has('privacy-policy')) {
    return <iframe title="Lumora Privacy Policy" srcDoc={privacyPolicy} style={{ border: 0, display: 'block', height: '100dvh', width: '100%' }} />
  }
  return <>
    {(appStarted || !deletionOpen) &&
      <div hidden={deletionOpen} style={{ display: deletionOpen ? 'none' : 'contents' }}>
        <LumoraRoot deletionOpen={deletionOpen} />
      </div>}
    {deletionOpen && <AccountDeletion />}
  </>
}

class StartupBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  // React keeps errors caught here away from window.onerror, so report them to PostHog directly.
  componentDidCatch(error) { posthog.captureException(error); window.lumoraStartupFailed('render'); }
  componentDidMount() { if (!this.state.failed) window.lumoraStartupReady(); }
  render() { return this.state.failed ? null : this.props.children; }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StartupBoundary><Route /></StartupBoundary>
  </React.StrictMode>,
)

if (import.meta.env.PROD && !window.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/offline.js').catch(() => {})
}
