import { permissionResult, report } from './analytics.js';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  androidNotifications, LocalNotifications, NativeApp, nativeNotificationsAvailable, reconcileNotifications, encouragementNotifications,
} from './nativeNotifications.js';
import {notificationPreferences, reminderNotifications, timerNotifications} from './notificationSchedule.js';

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

export function useStudyNotifications({uid, ready, revision, getSchedule, onOpen, beforeRefresh, encouragementMessages}) {
  const [preferencesByUser, setPreferences] = useState(null);
  const [permission, setPermission] = useState({display:'unknown', exact:false});
  const [status, setStatus] = useState('');
  const permissionRequest = useRef(null);
  const tap = useRef(null);
  const encouragementOwner = useRef(null);
  const latest = useRef(null);
  const refreshRevision = useRef(0);

  const storedPreferences = useMemo(() => loadPreferences(uid), [uid]);
  const preferences = preferencesByUser && preferencesByUser.uid === uid ? preferencesByUser.value : storedPreferences;
  latest.current = {uid, ready, preferences, getSchedule, onOpen, beforeRefresh};

  const refresh = useCallback(async () => {
    const version = ++refreshRevision.current;
    const {uid, ready, preferences, getSchedule, beforeRefresh} = latest.current;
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
    if (removeAll || (encouragementOwner.current && encouragementOwner.current !== owner)) {
      void encouragementNotifications.clear().catch(() => {});
    }
    encouragementOwner.current = owner;
    void reconcileNotifications({owner, ...(removeAll ? {desired:[]} : {}), clearDelivered:removeAll})
      .catch(() => setStatus('Lumora couldn’t clear notifications. Try again.'));
  }, []);

  useEffect(() => {
    void refresh();
    const pending = tap.current;
    if (uid && ready && pending) {
      tap.current = null;
      if (pending.owner === uid) {report('notification_opened');latest.current.onOpen(pending.kind);}
    }
  }, [uid, ready, preferencesByUser, revision, refresh]);

  useEffect(() => {
    if (!nativeNotificationsAvailable || !uid || !ready || permission.display !== "granted" || !encouragementMessages?.length) return;
    let active = true;
    void encouragementNotifications.deliver(uid, encouragementMessages,
      () => active && latest.current.uid === uid && latest.current.ready && !document.hidden).catch(() => {});
    return () => { active = false; };
  }, [uid, ready, permission.display, encouragementMessages]);

  useEffect(() => {
    if (!nativeNotificationsAvailable) return;
    const appHandle = NativeApp.addListener('appStateChange', ({isActive}) => { if (isActive) void refresh(); });
    const actionHandle = LocalNotifications.addListener('localNotificationActionPerformed', ({notification}) => {
      const extra = notification.extra;
      if (!extra?.owner || !['timer','daily','streak','exams','plans','encouragement'].includes(extra.kind)) return;
      const current = latest.current;
      if (!current.ready || !current.uid) tap.current = extra;
      else if (current.uid === extra.owner) {report('notification_opened');current.onOpen(extra.kind);}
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
      latest.current.preferences = value;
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
        if (display === 'prompt' || display === 'prompt-with-rationale') permissionResult((await LocalNotifications.requestPermissions()).display);
      } catch {
        permissionResult('failed');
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

  return {preferences, permission, status, saveTones:tones=>save({tones}), saveLiveTimer:liveTimer=>save({liveTimer}), change, enablePermission, requestExact, refresh, clearForAccount};
}
