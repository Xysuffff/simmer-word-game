// A played round over CDP, no dependencies: opens the game at a desktop viewport, starts the daily
// pot from the keyboard, clicks real tiles, pours, and reports the state and any console noise. The
// portrait run repeats it at 420x860 and saves one frame, so both layouts are exercised. Run from the
// repository root: node tools/play-test.mjs
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8732;
const DEBUG_PORT = 9335;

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
      const len = data.length;
      const head = len < 126
        ? Buffer.from([0x81, 0x80 | len])
        : len < 65536
          ? Buffer.from([0x81, 0x80 | 126, len >> 8, len & 0xff])
          : (() => { const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 0x80 | 127; h.writeBigUInt64BE(BigInt(len), 2); return h; })();
      for (let i = 0; i < len; i += 1) data[i] ^= mask[i % 4];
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
  const dir = mkdtempSync(join(tmpdir(), 'play-'));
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
  return { send, events, close: () => { session.kill(); chrome.kill(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: 'game', stdio: 'ignore' });
await wait(800);
const chrome = await launch();
await chrome.send('Page.enable');
await chrome.send('Network.enable');
await chrome.send('Network.setCacheDisabled', { cacheDisabled: true });
await chrome.send('Runtime.enable');
await chrome.send('Log.enable');

const evaluate = async (expression) => (await chrome.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

async function key(code, keyName) {
  await chrome.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: 0 });
  await chrome.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName });
  await wait(80);
}

async function clickTile(letter) {
  const box = await evaluate(`(() => { const r = window.__tilePoint(${JSON.stringify(letter)}); return r ? JSON.stringify(r) : null; })()`);
  if (box === null) return false;
  const rect = JSON.parse(box);
  await chrome.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, button: 'left', clickCount: 1 });
  await chrome.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, button: 'left', clickCount: 1 });
  return true;
}

async function round(width, height, shotName) {
  await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await chrome.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await wait(900);
  await key('Digit1', '1');
  await key('Enter', 'Enter');
  await wait(400);
  let state = JSON.parse(await evaluate('JSON.stringify(window.__debugState())'));
  console.log(`${width}x${height} after start:`, JSON.stringify(state));

  const pick = JSON.parse(await evaluate('JSON.stringify(window.__pickWord())'));
  console.log('picked word:', JSON.stringify(pick));
  for (const letter of pick?.word ?? []) await clickTile(letter);
  await wait(250);
  state = JSON.parse(await evaluate('JSON.stringify(window.__debugState())'));
  console.log(`after clicking tiles: rack ${state.rack}, message "${state.message}"`);

  await key('Enter', 'Enter');
  await wait(400);
  state = JSON.parse(await evaluate('JSON.stringify(window.__debugState())'));
  console.log(`after pour: score ${state.score}, combo ${state.combo}, flames ${state.flames}, level ${state.level}, message "${state.message}"`);

  await key('Escape', 'Escape');
  await key('Escape', 'Escape');
  await key('KeyV', 'v');
  await key('KeyS', 's');
  await wait(200);

  const shot = await chrome.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(shotName, Buffer.from(shot.data, 'base64'));
  return state;
}

const desktop = await round(1280, 720, 'tools/frames/play-desktop.png');
const portrait = await round(420, 860, 'tools/frames/play-portrait.png');

await wait(200);
const logs = chrome.events
  .filter((e) => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded')
  .map((e) => (e.params.exceptionDetails?.exception?.description ?? JSON.stringify(e.params)).slice(0, 400));
chrome.close();
server.kill();
console.log(logs.length ? `console/logs:\n${logs.join('\n')}` : 'console: clean');
if (desktop.score <= 0) console.log('WARN: desktop pour scored nothing');
console.log('portrait frame:', readFileSync('screenshots/_play-portrait.png').length, 'bytes');
if (portrait.level < 1) console.log('WARN: portrait run did not start');
