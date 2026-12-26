import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parse} from '@babel/parser';

test("private group reads use membership-scoped callables", async () => {
  const source = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const calls = [];
  const context = vm.createContext({
    getWeekKey: () => "2026-W48",
    launchCall: (name, data) => {
      calls.push([name, data]);
      return Promise.resolve({ ok: true, rows: [] });
    },
  });
  for (const name of ["fbLoadGroups", "fbLoadGroupBoard"]) {
    const fn = ast.program.body.find(node => node.type === "FunctionDeclaration" && node.id.name === name);
    vm.runInContext(source.slice(fn.start, fn.end), context);
  }
  await context.fbLoadGroups("unrelated-user");
  await context.fbLoadGroupBoard({ id: "group-1", members: ["ignored"] });
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ["getLaunchGroups", undefined],
    ["getLaunchGroupBoard", { groupId: "group-1", view: "weekly", weekKey: "2026-W48" }],
  ]));
});

test("community calls work when wallet and study saving are disabled", async () => {
  const source = fs.readFileSync(new URL("./LaunchSafety.jsx", import.meta.url), "utf8");
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const calls = [];
  const context = vm.createContext({
    LAUNCH_SERVICES_ENABLED: false,
    STUDY_SAVING_ENABLED: false,
    functions: {},
    auth: { currentUser: {} },
    accountRequest: async (_, action) => {
      calls.push(action);
      return { ok: true };
    },
    httpsCallable: (_, name) => async () => {
      calls.push(name);
      return { data: { ok: true } };
    },
  });
  for (const node of ast.program.body) {
    if (node.type === "VariableDeclaration" &&
        ["studyCallables", "walletCallables", "accountBoardCalls"].includes(node.declarations[0].id.name)) {
      vm.runInContext(source.slice(node.start, node.end), context);
    }
    if (node.declaration?.id?.name === "launchCall") {
      vm.runInContext(source.slice(node.declaration.start, node.declaration.end), context);
    }
  }
  const community = ["acceptCommunityTerms", "getLaunchGlobalBoard", "setLaunchGlobalRanking", "getLaunchGroups",
    "getLaunchGroupBoard", "updateLaunchGroup", "sendLaunchFriendRequest", "launchUserSafety"];
  for (const name of community) assert.equal((await context.launchCall(name)).ok, true, name);
  for (const name of ["saveLaunchSession", "editLaunchSession", "updateLaunchWallet", "claimLaunchGroupReward"]) {
    assert.equal((await context.launchCall(name)).ok, false, name);
  }
  assert.deepEqual(calls, community);
  context.accountRequest = async () => {
    throw Object.assign(new Error("Unknown account action."), { status: 400 });
  };
  assert.equal((await context.launchCall("getLaunchGlobalBoard")).ok, true);
  assert.equal(calls.at(-1), "getLaunchGlobalBoard");
  const count = calls.length;
  context.accountRequest = async () => {
    throw Object.assign(new Error("Community access is suspended."), { status: 403 });
  };
  assert.equal((await context.launchCall("getLaunchGlobalBoard")).ok, false);
  assert.equal(calls.length, count);
});
