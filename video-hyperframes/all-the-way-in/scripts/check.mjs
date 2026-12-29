// HyperFrames' own check, on what is in src/ now.   node scripts/check.mjs [any flag of `hyperframes check`]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const version = readFileSync('package.json', 'utf8').match(/hyperframes@[\d.]+/)[0];
const run = (cmd, args) => { const { status } = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, HYPERFRAMES_NO_WARM_CHECK: '1' } }); if (status) process.exit(status); }; // or it leaves a browser open for the next check
run('node', ['scripts/build.mjs']);
run('npx', ['--yes', version, 'check', ...process.argv.slice(2)]);
