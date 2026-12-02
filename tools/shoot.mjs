// Screenshot capture over CDP with no dependencies: a stdlib WebSocket client, a static server and a
// shot loop driven by shots.json. PNG at 1280x720; a frame over the cap is quantised by PIL and
// re-checked, and a repeated hash is refused. Run from the repository root: node tools/shoot.mjs
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8731;
const DEBUG_PORT = 9334;
const CAP = 262144;
const SHOTS = JSON.parse(readFileSync('shots.json', 'utf8'));

function wsConnect(url) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const socket = net.connect(Number(u.port), u.hostname, () => {
      socket.write(`GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\n` +
        `Connection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    let buffer = Buffer.alloc(0);
    let open = false;
    const handlers = new Set();
    const frame = (payload) => {
      const data = Buffer.from(payload);
      const mask = randomBytes(4);
      let head;
      if (data.length < 126) {
        head = Buffer.from([0x81, 0x80 | data.length]);
      } else if (data.length < 65536) {
        head = Buffer.alloc(4);
        head[0] = 0x81;
        head[1] = 0x80 | 126;
        head.writeUInt16BE(data.length, 2);
      } else {
        head = Buffer.alloc(10);
        head[0] = 0x81;
        head[1] = 0x80 | 127;
        head.writeBigUInt64BE(BigInt(data.length), 2);
      }
      for (let i = 0; i < data.length; i += 1) data[i] ^= mask[i % 4];
      socket.write(Buffer.concat([head, mask, data]));
    };
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!open) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end === -1) return;
        if (!/HTTP\/1\.1 101/.test(buffer.subarray(0, end).toString())) return reject(new Error('ws refused'));
        open = true;
        buffer = buffer.subarray(end + 4);
        resolve({ send: (o) => frame(JSON.stringify(o)), on: (fn) => handlers.add(fn), kill: () => socket.destroy() });
      }
      while (buffer.length >= 2) {
        const len0 = buffer[1] & 0x7f;
        const off = len0 === 126 ? 4 : len0 === 127 ? 10 : 2;
        const len = len0 === 126 ? buffer.readUInt16BE(2) : len0 === 127 ? Number(buffer.readBigUInt64BE(2)) : len0;
        if (buffer.length < off + len) return;
        const payload = buffer.subarray(off, off + len);
        buffer = buffer.subarray(off + len);
        if ((buffer[0] & 0x0f) !== 8 && payload.length) handlers.forEach((fn) => fn(payload.toString()));
      }
    });
    socket.on('error', (e) => !open && reject(e));
  });
}

async function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'shot-'));
  const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${dir}`,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
  let pages = null;
  for (let i = 0; i < 80 && !pages; i += 1) {
    try { pages = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json(); } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  const page = pages.find((p) => p.type === 'page');
  const session = await wsConnect(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  session.on((text) => {
    const msg = JSON.parse(text);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); }
    else if (msg.method) events.push(msg);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { id += 1; pending.set(id, { resolve, reject }); session.send({ id, method, params }); });
  return { send, events, close: () => { session.kill(); chrome.kill(); rmSync(dir, { recursive: true, force: true }); } };
}

function shrink(file) {
  const script = `
import sys
from PIL import Image
img = Image.open(sys.argv[1]).convert("RGB")
for colours in (192, 128, 96, 64):
    img.convert("P", palette=Image.ADAPTIVE, colors=colours).save(sys.argv[1], optimize=True)
    if __import__("os").path.getsize(sys.argv[1]) <= ${CAP}:
        break
`;
  const proc = spawn('python3', ['-c', script, file], { stdio: 'inherit' });
  return new Promise((resolve) => proc.on('exit', resolve));
}

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: 'game', stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
mkdirSync('screenshots', { recursive: true });
const chrome = await launch();
const hashes = new Set();
const logs = [];

await chrome.send('Page.enable');
await chrome.send('Network.enable');
await chrome.send('Network.setCacheDisabled', { cacheDisabled: true });
await chrome.send('Runtime.enable');
await chrome.send('Log.enable');
await chrome.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

for (const spec of SHOTS) {
  await chrome.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${spec.query}` });
  let ready = false;
  for (let i = 0; i < 150 && !ready; i += 1) {
    await new Promise((r) => setTimeout(r, 120));
    const res = await chrome.send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    ready = res.result?.value === true;
  }
  if (!ready) {
    const dump = chrome.events
      .filter((e) => e.method === 'Runtime.exceptionThrown' || e.method === 'Runtime.consoleAPICalled' || e.method === 'Log.entryAdded')
      .map((e) => JSON.stringify(e.params).slice(0, 900));
    console.log(`--- ${spec.name} never ready ---\n${dump.join('\n') || 'no console output'}`);
    const probe = await chrome.send('Runtime.evaluate', { expression: 'document.body.innerHTML.slice(0,300)', returnByValue: true });
    console.log('body:', probe.result?.value);
    throw new Error(`${spec.name}: shot never ready`);
  }
  await new Promise((r) => setTimeout(r, 120));
  const res = await chrome.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  let bytes = Buffer.from(res.data, 'base64');
  const inBand = await chrome.send('Runtime.evaluate', { expression: 'window.__inBand ? String(window.__inBand()) : "-"', returnByValue: true });
  console.log(`${spec.name}: in-band word ${inBand.result?.value}`);
  const state = await chrome.send('Runtime.evaluate', { expression: 'window.__shotState ?? ""', returnByValue: true });
  console.log(`${spec.name} state: ${state.result?.value}`);
  const dbg = await chrome.send('Runtime.evaluate', {
    expression: 'window.__debug ? JSON.stringify({ n: window.__debug.count(), hand: window.__debug.hand(), any: window.__debug.candidates(window.__debug.hand().split(""), 4, (w) => w.length).slice(0, 6) }) : "-"',
    returnByValue: true,
  });
  console.log(`${spec.name}: debug ${dbg.result?.value}`);
  const file = join('screenshots', spec.name);
  writeFileSync(file, bytes);
  if (bytes.length > CAP) {
    await shrink(file);
    bytes = readFileSync(file);
  }
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (bytes.length > CAP) throw new Error(`${spec.name}: ${bytes.length} bytes over cap`);
  if (hashes.has(hash)) throw new Error(`${spec.name}: duplicate hash`);
  hashes.add(hash);
  console.log(`${spec.name}: ${bytes.length} bytes`);
}

for (const e of chrome.events) {
  if (e.method === 'Runtime.consoleAPICalled') logs.push(`console.${e.params.type}: ${(e.params.args ?? []).map((a) => a.value ?? a.description).join(' ')}`);
  if (e.method === 'Runtime.exceptionThrown') logs.push(`exception: ${e.params.exceptionDetails.text} ${e.params.exceptionDetails.exception?.description ?? ''}`);
  if (e.method === 'Log.entryAdded') logs.push(`log.${e.params.entry.level}: ${e.params.entry.text}`);
}
chrome.close();
server.kill();
const clean = logs.filter((l) => !/DevTools|Autofill|favicon\.ico/.test(l));
console.log(clean.length ? clean.join('\n') : 'console: clean');
for (const f of readdirSync('screenshots')) console.log(f, statSync(join('screenshots', f)).size);
