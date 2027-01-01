import { spawn } from 'node:child_process';

function run(name, args, color) {
  const proc = spawn('npm', args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  proc.stdout.on('data', (d) =>
    d.toString().split('\n').filter(Boolean).forEach((line) => console.log(`${prefix}${line}`)),
  );
  proc.stderr.on('data', (d) =>
    d.toString().split('\n').filter(Boolean).forEach((line) => console.error(`${prefix}${line}`)),
  );
  return proc;
}

const api = run('API', ['run', 'dev', '--workspace=@businesslens/api'], '33');
const web = run('WEB', ['run', 'dev', '--workspace=@businesslens/web'], '36');

function stopAll() {
  api.kill('SIGINT');
  web.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
