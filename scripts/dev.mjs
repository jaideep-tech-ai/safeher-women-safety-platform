import { spawn } from 'node:child_process';

const processes = [
  spawn('npm', ['run', 'dev:server'], { stdio: 'inherit', shell: true }),
  spawn('npm', ['run', 'dev:client'], { stdio: 'inherit', shell: true })
];

function shutdown() {
  for (const p of processes) {
    p.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
