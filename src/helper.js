// Keeps one hidden helper.ps1 running and passes it requests. If it stops or hangs, the next request starts a new one.
const { spawn } = require('node:child_process');
const path = require('node:path');
const readline = require('node:readline');

const TIMEOUT_MS = 10000;
const RESTART_MS = 3000;
const command = () => (process.env.DECKHELPER_HELPER ? [process.execPath, [process.env.DECKHELPER_HELPER]]
  : ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'helper.ps1')]]);

let child = null;
let startedAt = 0;
let nextId = 1;
const waiting = new Map(); // id -> resolve

function stop(which) {
  if (child !== which) return;
  child = null;
  which.kill();
  for (const answer of waiting.values()) answer({ error: 'helper stopped' });
  waiting.clear();
}

function start() {
  startedAt = Date.now();
  const mine = spawn(...command(), { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  child = mine;
  mine.on('error', () => stop(mine));
  mine.on('exit', () => stop(mine));
  mine.stdin.on('error', () => {});
  readline.createInterface({ input: mine.stdout }).on('line', (line) => {
    let reply;
    try { reply = JSON.parse(line); } catch { return; }
    waiting.get(reply.id)?.(reply);
    waiting.delete(reply.id);
  });
}

// Always resolves; a reply with `error` means it didn't work.
function ask(cmd, more = {}) {
  if (!child) {
    if (Date.now() - startedAt < RESTART_MS) return Promise.resolve({ error: 'helper stopped' });
    start();
  }
  const mine = child;
  const id = nextId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => stop(mine), TIMEOUT_MS);
    waiting.set(id, (reply) => { clearTimeout(timer); resolve(reply); });
    // Plain ASCII, so titles in any language arrive whole whatever the PC's language is.
    const text = JSON.stringify({ id, cmd, ...more }).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    mine.stdin.write(`${text}\n`);
  });
}

module.exports = { ask };
