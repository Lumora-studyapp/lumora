import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  androidNotifications, LocalNotifications, NativeApp, nativeNotificationsAvailable, reconcileNotifications,
} from './nativeNotifications.js';
import {completedSessionNotification, notificationPreferences, reminderNotifications, timerNotifications} from './notificationSchedule.js';

const key = uid => 'lumora.notifications.preferences:' + uid;

function loadPreferences(uid) {
  try { return notificationPreferences(JSON.parse(localStorage.getItem(key(uid)))); }
  catch { return notificationPreferences(); }
}

async function nativePermission() {
  const {display} = await LocalNotifications.checkPermissions();
  const exact = androidNotifications && display === 'granted' &&
    (await LocalNotifications.checkExactNotificationSetting().catch(() => null))?.exact_alarm === 'granted';
  return {display, exact};
}

export function useStudyNotifications({uid, ready, revision, getSchedule, onOpen, beforeRefresh}) {
  const [preferencesByUser, setPreferences] = useState(null);
  const [permission, setPermission] = useState({display:'unknown', exact:false});
  const [status, setStatus] = useState('');
  const [completion, setCompletion] = useState(null);
  const permissionRequest = useRef(null);
  const tap = useRef(null);
  const latest = useRef(null);
  const refreshRevision = useRef(0);

  const storedPreferences = useMemo(() => loadPreferences(uid), [uid]);
  const preferences = preferencesByUser && preferencesByUser.uid === uid ? preferencesByUser.value : storedPreferences;
  latest.current = {uid, ready, preferences, completion, getSchedule, onOpen, beforeRefresh};

  const refresh = useCallback(async () => {
    const version = ++refreshRevision.current;
    const {uid, ready, preferences, getSchedule, completion, beforeRefresh} = latest.current;
    if (!nativeNotificationsAvailable || !uid || !ready || permissionRequest.current) return;
    try {
      const current = await nativePermission();
      if (version !== refreshRevision.current || latest.current.uid !== uid) return;
      await beforeRefresh?.();
      if (version !== refreshRevision.current || latest.current.uid !== uid) return;
      setPermission(current);
      const now = Date.now();
      const source = getSchedule();
      const desired = current.display !== 'granted' ? [] : [
        ...(preferences.timer ? timerNotifications(source.timer, now) : []),
        ...reminderNotifications(preferences, source, now),
        ...(preferences.timer && completion?.owner === uid && completion.item.at > now ? [completion.item] : []),
      ];
      await reconcileNotifications({owner:uid, desired, tones:preferences.tones, exact:current.exact,
        timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
      if (version === refreshRevision.current) setStatus('');
    } catch {
      if (version === refreshRevision.current) setStatus('Lumora couldn’t update notifications. Try again.');
    }
  }, []);

  const clearForAccount = useCallback((owner, removeAll = false) => {
    if (!nativeNotificationsAvailable) return;
    ++refreshRevision.current;
    void reconcileNotifications({owner, ...(removeAll ? {desired:[]} : {}), clearDelivered:removeAll})
      .catch(() => setStatus('Lumora couldn’t clear notifications. Try again.'));
  }, []);

  useEffect(() => {
    void refresh();
    const pending = tap.current;
    if (uid && ready && pending) {
      tap.current = null;
      if (pending.owner === uid) latest.current.onOpen(pending.kind);
    }
  }, [uid, ready, preferencesByUser, revision, completion, refresh]);

  useEffect(() => {
    if (!nativeNotificationsAvailable) return;
    const appHandle = NativeApp.addListener('appStateChange', ({isActive}) => { if (isActive) void refresh(); });
    const actionHandle = LocalNotifications.addListener('localNotificationActionPerformed', ({notification}) => {
      const extra = notification.extra;
      if (!extra?.owner || !['timer','daily','streak','exams','plans'].includes(extra.kind)) return;
      const current = latest.current;
      if (!current.ready || !current.uid) tap.current = extra;
      else if (current.uid === extra.owner) current.onOpen(extra.kind);
    });
    return () => {
      for (const handle of [appHandle, actionHandle]) void handle.then(value => value.remove()).catch(() => {});
    };
  }, [refresh]);

  function save(patch) {
    if (!uid) return false;
    const value = notificationPreferences({...latest.current.preferences, ...patch});
    try {
      localStorage.setItem(key(uid), JSON.stringify(value));
      setPreferences({uid, value});
      return true;
    } catch {
      setStatus('Notification preferences couldn’t be saved on this device.');
      return false;
    }
  }

  async function change(patch) {
    save(patch);
    if (!Object.values(patch).includes(true)) return;
    await enablePermission();
  }

  async function enablePermission() {
    if (permissionRequest.current) return permissionRequest.current;
    const operation = (async () => {
      try {
        const {display} = await LocalNotifications.checkPermissions();
        if (display === 'prompt' || display === 'prompt-with-rationale') await LocalNotifications.requestPermissions();
      } catch {
        setStatus('Lumora couldn’t request notification access.');
      }
    })();
    permissionRequest.current = operation;
    ++refreshRevision.current;
    await operation;
    permissionRequest.current = null;
    await refresh();
  }

  async function requestExact() {
    try { await LocalNotifications.changeExactNotificationSetting(); }
    catch { setStatus('Couldn’t open Android alarm settings.'); }
    await refresh();
  }

  const notifyCompletion = useCallback(async (owner, sessionId) => {
    if (!nativeNotificationsAvailable || !owner || owner !== latest.current.uid || !sessionId ||
        !latest.current.preferences.timer) return;
    try {
      const {isActive} = await NativeApp.getState();
      if (isActive || owner !== latest.current.uid) return;
      setCompletion(previous => previous?.owner === owner && previous.item.key === sessionId ? previous :
        {owner, item:completedSessionNotification(sessionId, Date.now() + 2000)});
    } catch { /* Session recording succeeds independently of notifications. */ }
  }, []);

  return {preferences, permission, status, saveTones:tones=>save({tones}), saveLiveTimer:liveTimer=>save({liveTimer}), change, enablePermission, requestExact, refresh, clearForAccount, notifyCompletion};
}
