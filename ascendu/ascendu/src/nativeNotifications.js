import {Capacitor} from '@capacitor/core';
import {App} from '@capacitor/app';
import {LocalNotifications} from '@capacitor/local-notifications';
import {createEncouragementNotifications} from './encouragementNotifications.js';
import {ownsNotification} from './notificationSchedule.js';
import {normalizeNotificationTones, NOTIFICATION_TONES} from './notificationTones.js';

export const nativeNotificationsAvailable = Capacitor.isNativePlatform();
export const androidNotifications = Capacitor.getPlatform() === 'android';
export {App as NativeApp, LocalNotifications};

export function createNotificationQueue(plugin, {android = false, now = Date.now, storage} = {}) {
  const ownershipKey = 'lumora.notifications.scheduledOwner';
  let knownOwner;
  try { knownOwner = storage?.getItem(ownershipKey); } catch { /* Storage is optional. */ }
  const createdChannels = new Set();
  let revision = 0;
  let tail = Promise.resolve();
  return function enqueue({owner, desired, tones: savedTones, exact = false, clearDelivered = false, timeZone = ''}) {
    const version = ++revision;
    const operation = tail.then(async () => {
      if (version !== revision) return;
      const {notifications} = await plugin.getPending();
      if (version !== revision) return;
      const owned = notifications.filter(({id}) => ownsNotification(id));
      const tones = normalizeNotificationTones(savedTones);
      const channels = new Map();
      const wanted = new Map((desired || []).filter(item => item.on || item.at > now()).map(item => {
        const category = item.kind === 'timer' ? 'timer' : 'reminder';
        const precise = android && exact && category === 'timer' && !item.on;
        const tone = NOTIFICATION_TONES.find(choice => choice.id === tones[category]);
        const channelId = `lumora-${category}-${tone.id}`;
        const sound = android ? (tone.file?.replaceAll('-', '_') || 'lumora_silent.wav') : tone.file;
        if (android) channels.set(channelId, {
          id:channelId, name:`${category === 'timer' ? 'Study timers' : 'Study reminders'} · ${tone.label}`,
          importance:category === 'timer' ? 4 : 3, sound,
        });
        const signature = JSON.stringify([item.key, item.kind, item.at, item.on, precise, timeZone, tone.id]);
        return [item.id, {
          id: item.id, title: item.title, body: item.body,
          schedule: item.on ? {on: item.on} : {at: new Date(item.at), allowWhileIdle: item.kind === 'timer'},
          ...(sound ? {sound} : {}),
          ...(android ? {channelId, isExactNotification: precise} : {}),
          foreground: false,
          extra: {owner, signature, kind: item.kind},
        }];
      }));
      for (const [id, channel] of channels) {
        if (!createdChannels.has(id)) {
          try { await plugin.createChannel(channel); }
          catch (error) { if (error?.code !== 'UNAVAILABLE') throw error; }
          createdChannels.add(id);
          if (version !== revision) return;
        }
      }
      const same = (pending, next) => pending.extra?.owner === owner && pending.extra?.signature === next?.extra.signature;
      const obsolete = owned.filter(item => desired === undefined ? item.extra?.owner !== owner : !same(item, wanted.get(item.id)));
      if (obsolete.length) await plugin.cancel({notifications: obsolete.map(({id}) => ({id}))});
      if (version !== revision) return;
      // Android's delivered records omit the ownership metadata. Clear the
      // tray at account transitions, rather than after each ordinary refresh.
      if (clearDelivered || (knownOwner ?? null) !== (owner ?? null)) {
        const delivered = (await plugin.getDeliveredNotifications()).notifications.filter(item => ownsNotification(item.id));
        if (version !== revision) return;
        if (delivered.length) await plugin.removeDeliveredNotifications({notifications: delivered});
      }
      if (version !== revision) return;
      knownOwner = owner;
      try {
        if (owner) storage?.setItem(ownershipKey, owner);
        else storage?.removeItem(ownershipKey);
      } catch { /* Keep the in-memory owner when local storage is unavailable. */ }
      const updates = [...wanted.values()].filter(next =>
        (!next.schedule.at || next.schedule.at.getTime() > now()) &&
        !owned.some(item => item.id === next.id && same(item, next)));
      if (updates.length) await plugin.schedule({notifications: updates});
    });
    tail = operation.catch(() => {});
    return operation;
  };
}

const deviceStorage = {
  getItem: key => globalThis.localStorage?.getItem(key),
  setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
  removeItem: key => globalThis.localStorage?.removeItem(key),
};
export const reconcileNotifications = createNotificationQueue(LocalNotifications, {android: androidNotifications, storage: deviceStorage});

export const encouragementNotifications = createEncouragementNotifications(LocalNotifications, {android: androidNotifications, storage: deviceStorage});
