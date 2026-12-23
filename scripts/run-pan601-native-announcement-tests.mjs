import { spawnSync } from 'node:child_process';
const files = ['tests/pan601/native-announcements.test.mjs', 'tests/pan601/registration.test.mjs'];
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--list') process.stdout.write(JSON.stringify(files) + '\n');
  else {
    if (args.length || /--test-(?:name-pattern|skip-pattern|only)/.test(process.env.NODE_OPTIONS ?? '') || process.env.NODE_TEST_CONTEXT) throw new Error('PAN601_TEST_ARGUMENT_DENIED');
    const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit' });
    if (run.error || run.signal || run.status === null) throw new Error('PAN601_TEST_PROCESS_INTERRUPTED');
    process.exitCode = run.status;
  }
} catch (e) {
  process.stderr.write((e instanceof Error ? e.message : 'PAN601_TEST_TOOLING_UNAVAILABLE') + '\n');
  process.exitCode = 1;
}
