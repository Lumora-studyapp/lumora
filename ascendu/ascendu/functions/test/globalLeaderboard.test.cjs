const assert = require("node:assert/strict");
const test = require("node:test");
const { createLaunchAccess } = require("../launchAccess");
const { getStudyWeekKey } = require("../studyWeek");

function fixture() {
  const accounts = ["viewer", "optin", "private", "blocked", "suspended", "deleting", "stale"];
  const documents = new Map(accounts.flatMap(name => [
    [`launch_accounts/${name}`, { eligible: true, termsVersion: 1 }],
    [`usernames/${name}`, { uid: name }],
  ]));
  for (const name of accounts.slice(1).filter(name => name !== "private")) {
    documents.get(`launch_accounts/${name}`).globalRankingUsername = name;
  }
  documents.get("launch_accounts/suspended").communitySuspended = true;
  documents.get("usernames/stale").uid = "another-owner";
  documents.set("accountDeletionLocks/deleting", {});
  documents.set("launch_blocks/blocked/blocked/viewer", {});
  documents.set(`leaderboard_weekly/${getStudyWeekKey()}`, {
    optin: { totalSecs: 500, sessions: 1, subjects: { privateSubject: 500 } },
    OptIn: { totalSecs: 250, sessions: 1 },
    viewer: { totalSecs: 250, sessions: 1 },
    private: { totalSecs: 950, sessions: 3 },
    blocked: { totalSecs: 950, sessions: 3 },
    suspended: { totalSecs: 950, sessions: 3 },
    deleting: { totalSecs: 950, sessions: 3 },
    stale: { totalSecs: 950, sessions: 3 },
  });
  documents.set("leaderboard_alltime/data", { optin: { totalSecs: 1000, sessions: 3 } });
  documents.set("leaderboard_weekly/2000-W01", { optin: { totalSecs: 400, sessions: 1 } });
  documents.set("leaderboard_groups/test-group", { members: ["viewer", "optin", "blocked"] });
  const snapshot = path => ({ id: path.split("/").at(-1), exists: documents.has(path), data: () => documents.get(path) });
  const collection = path => ({
    doc: id => ({ get: async () => snapshot(`${path}/${id}`), collection: name => collection(`${path}/${id}/${name}`), path: `${path}/${id}` }),
    where: (field, operator, value) => ({
      limit() { return this; },
      get: async () => {
        const docs = [...documents.keys()].filter(key => key.slice(0, key.lastIndexOf("/")) === path)
          .map(snapshot).filter(doc => operator === "in" ? value.includes(doc.data()[field]) : value === doc.data()[field]);
        return { empty: docs.length === 0, docs };
      },
    }),
  });
  const db = {
    collection,
    getAll: async (...refs) => Promise.all(refs.filter(ref => typeof ref.get === "function").map(ref => ref.get())),
    runTransaction: async action => action({
      get: ref => ref.get(),
      update: (ref, changes) => Object.assign(documents.get(ref.path), changes),
    }),
  };
  return { ...createLaunchAccess(db), documents };
}

const request = data => ({ auth: { uid: "viewer" }, data });

test("global ranks show only authorized opt-in totals and merge legacy name variants", async () => {
  const service = fixture();
  const { rows } = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(rows, [{ username: "optin", totalSecs: 750, sessions: 2 }]);
  const allTime = await service.getLaunchGlobalBoard.run(request({ view: "allTime" }));
  assert.equal(allTime.rows[0].totalSecs, 1000);
  const past = await service.getLaunchGlobalBoard.run(request({ view: "past", weekKey: "2000-W01" }));
  assert.equal(past.rows[0].totalSecs, 400);
});

test("participation is reversible without deleting study totals", async () => {
  const service = fixture();
  await service.setLaunchGlobalRanking.run(request({ enabled: true }));
  const joined = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(joined.rows.map(row => row.username), ["optin", "viewer"]);
  await service.setLaunchGlobalRanking.run(request({ enabled: false }));
  const left = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(left.rows.map(row => row.username), ["optin"]);
});

test("global and group ranks share only character fields with permitted viewers", async () => {
  const service = fixture();
  service.documents.set("prefs/optin", {
    activeSkin: "lumora-scholar-woman",
    characterAvatar: { model: "woman", skin: "#B97752", hairColor: "#573626", privateNote: "omit" },
    subjects: [{ label: "Private" }],
    avatarStudio: { look: { extra: "omit" } },
  });
  service.documents.set("prefs/blocked", { activeSkin: "einstein" });
  const expected = {
    username: "optin", totalSecs: 750, sessions: 2,
    portrait: { skinId: "lumora-scholar-woman", character: { model: "woman", skin: "#B97752", hairColor: "#573626" } },
  };
  const global = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(global.rows, [expected]);
  const group = await service.getLaunchGroupBoard.run(request({ groupId: "test-group", view: "weekly", weekKey: getStudyWeekKey() }));
  assert.deepEqual(group.rows.map(row => row.username), ["optin", "viewer"]);
  assert.deepEqual(group.rows[0], { ...expected, subjects: {} });
});

test("global ranks require community access and a valid period", async () => {
  const service = fixture();
  await assert.rejects(service.getLaunchGlobalBoard.run({ data: { view: "weekly" } }), { code: "unauthenticated" });
  await assert.rejects(service.getLaunchGlobalBoard.run(request({ view: "past", weekKey: getStudyWeekKey() })), { code: "invalid-argument" });
  delete service.documents.get("launch_accounts/viewer").termsVersion;
  await assert.rejects(service.getLaunchGlobalBoard.run(request({ view: "weekly" })), { code: "failed-precondition" });
});
