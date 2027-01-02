const alerts = {
  praise: { id: 52860, title: "You received Praise", body: "You earned 150 coins. Open Lumora to see who cheered you on." },
  nudge: { id: 52861, title: "You received a study Nudge", body: "A friend is cheering you on. Ready to get back to studying?" },
};
const ids = Object.values(alerts).map(({ id }) => id);
const DAY = 24 * 60 * 60 * 1000;
const cursorKey = "lumora.notifications.encouragement";

export function createEncouragementNotifications(plugin, { storage, android = false, now = Date.now } = {}) {
  let tail = Promise.resolve();
  let generation = 0;
  let cursors;
  let channelReady = false;

  function enqueue(action) {
    const task = tail.then(action);
    tail = task.catch(() => {});
    return task;
  }

  return {
    deliver(owner, messages, isActive) {
      const version = generation;
      return enqueue(async () => {
        const active = () => generation === version && isActive();
        if (!active() || !messages.length) return;
        if (!cursors) {
          try { cursors = JSON.parse(storage?.getItem(cursorKey)) || []; }
          catch { cursors = []; }
          if (!Array.isArray(cursors)) cursors = [];
        }
        const current = cursors.filter(cursor => cursor?.owner === owner);
        const cutoff = now() - DAY;
        const unseen = Object.keys(alerts).flatMap(kind => {
          const message = messages.find(item => item.kind === kind && item.sentAt > cutoff &&
            item.sentAt > (current.find(cursor => cursor.kind === kind)?.sentAt || 0));
          return message ? [message] : [];
        });
        if (!unseen.length) return;
        if ((await plugin.checkPermissions()).display !== "granted" || !active()) return;
        const channelId = "lumora-study-encouragement";
        if (android && !channelReady) {
          await plugin.createChannel({ id: channelId, name: "Study encouragement", importance: 4 });
          channelReady = true;
        }
        if (!active()) return;
        await plugin.schedule({ notifications: unseen.map(({ kind }) => ({
          ...alerts[kind], ...(android ? { channelId } : {}), foreground: true,
          extra: { owner, kind: "encouragement" },
        })) });
        cursors = [
          ...unseen.map(({ kind, sentAt }) => ({ owner, kind, sentAt })),
          ...cursors.filter(cursor => cursor?.sentAt > cutoff &&
            !unseen.some(message => cursor.owner === owner && cursor.kind === message.kind)),
        ].slice(0, 20);
        try { storage?.setItem(cursorKey, JSON.stringify(cursors)); }
        catch { /* Deduplicate within this app session when storage is unavailable. */ }
      });
    },

    clear() {
      ++generation;
      return enqueue(async () => {
        const reserved = ids.map(id => ({ id }));
        await plugin.cancel({ notifications: reserved });
        await plugin.removeDeliveredNotifications({ notifications: reserved });
      });
    },
  };
}
