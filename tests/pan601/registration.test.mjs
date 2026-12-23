import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const entry = 'scripts/run-pan601-native-announcement-tests.mjs';
const files = ['tests/pan601/native-announcements.test.mjs', 'tests/pan601/registration.test.mjs'];

test('PAN601 entry enumerates exactly its tests and package script is registered', () => {
  const pkg = JSON.parse(readFileSync('package.json'));
  assert.ok(pkg.scripts['pan601:test']?.includes(entry));
  assert.equal(pkg.scripts.test.split('npm run pan601:test').length, 2);
  const r = spawnSync(process.execPath, [entry, '--list'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), files);
  assert.deepEqual(readdirSync('tests/pan601').filter((x) => x.endsWith('.test.mjs')).map((x) => 'tests/pan601/' + x).sort(), [...files].sort());
});

test('PAN601 delivery is backend-only: no events.deliver in model tool catalog or runner', () => {
  const src = readFileSync('src/pan601/native-announcements.mjs', 'utf8');
  assert.match(src, /MODEL_TOOL_CATALOG = Object\.freeze\(\[\]\)/);
  assert.doesNotMatch(src, /tools\s*:\s*\[|registerTool/);
});
