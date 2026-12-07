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
