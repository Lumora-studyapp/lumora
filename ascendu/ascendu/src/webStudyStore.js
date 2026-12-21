// One atomic IndexedDB record per account/session. The native adapter retains
// its protected file storage; web and Android use this durable browser outbox.
const DB_NAME = "lumora-study-outbox";
function openStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("sessions", { keyPath: ["uid", "id"] });
      store.createIndex("uid", "uid");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction(mode, perform) {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("sessions", mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error("Study storage transaction aborted"));
      try { perform(tx.objectStore("sessions"), value => { result = value; }); }
      catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}
export function webStudyAccess({ uid, action, id, insertOnly, updateOnly, value }) {
  if (!uid) return Promise.reject(new Error("Missing study account"));
  if (action === "list") return transaction("readonly", (store, done) => {
    const req = store.index("uid").getAll(uid);
    req.onsuccess = () => done({ records: req.result.map(row => row.value) });
  });
  if (action === "clear") return transaction("readwrite", store => {
    const req = store.index("uid").openKeyCursor(uid);
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); }
    };
  });
  if (!id) return Promise.reject(new Error("Missing study record"));
  return transaction("readwrite", store => {
    if (value === undefined) store.delete([uid, id]);
    else if (!insertOnly && !updateOnly) store.put({ uid, id, value });
    else {
      const req = store.get([uid, id]);
      req.onsuccess = () => {
        if (insertOnly && !req.result) store.add({ uid, id, value });
        if (updateOnly && req.result) store.put({ uid, id, value });
      };
    }
  });
}

let activeWrites = Promise.resolve();
// A readwrite IndexedDB transaction serializes operations across browser tabs.
// The read request runs only once the transaction owns the object store.
export function withWebStudyLock(action) {
  const result = activeWrites.then(() => transaction("readwrite", (store, done) => {
    const request = store.get(["", "active-study-lock"]);
    request.onsuccess = () => {
      try { done(action()); }
      catch (error) { done({ lockError: error }); }
    };
  })).then(value => {
    if (value?.lockError) throw value.lockError;
    return value;
  });
  activeWrites = result.catch(() => {});
  return result;
}