// Real-browser test via CDP: loads ?autotest=1, waits for the in-game
// self-check (story start, movement, spell cast, journal panel), screenshots.
// Usage: python3 -m http.server 8931 &  node tools/browser-test.mjs [chrome-path]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const chrome = process.argv[2] || process.env.HOME +
  '/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const proc = spawn(chrome, ['--no-sandbox', '--enable-unsafe-swiftshader',
  '--remote-debugging-port=9333', '--window-size=960,600', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch('http://localhost:9333/json')).json(); break; }
  catch { await sleep(500); }
}
if (!targets) { console.error('chrome did not start'); proc.kill(); process.exit(1); }
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(); const logs = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown')
    logs.push('EXCEPTION: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
};
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
});
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: 'http://localhost:8931/index.html?autotest=1' });
let title = '';
for (let i = 0; i < 30; i++) {
  await sleep(5000);
  const r = await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
  title = r.result?.result?.value || '';
  console.log('t=' + (i + 1) * 5 + 's title=' + title);
  if (title.startsWith('AUTOTEST')) break;
}
mkdirSync(new URL('../screenshots', import.meta.url), { recursive: true });
const shot = await send('Page.captureScreenshot', { format: 'png' });
if (shot.result?.data)
  writeFileSync(new URL('../screenshots/autotest.png', import.meta.url), Buffer.from(shot.result.data, 'base64'));
console.log(logs.length ? 'ERRORS:\n' + logs.slice(0, 10).join('\n') : 'no page exceptions');
proc.kill();
process.exit(title.startsWith('AUTOTEST mode=play') && !logs.length ? 0 : 1);
