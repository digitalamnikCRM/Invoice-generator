const { spawn } = require('node:child_process');
const path = require('node:path');

const serverProc = spawn(process.execPath, [path.join(__dirname, 'index.js')], {
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT || '5000' },
});

const viteProc = spawn(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['--prefix', path.join(__dirname, '..', 'client'), 'run', 'dev'],
  { stdio: 'inherit', shell: process.platform === 'win32' }
);

function shutdown() {
  serverProc.kill();
  viteProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
