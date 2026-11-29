// Development-only browser driver: launches the installed Chrome with the remote debugging
// protocol, opens the game (file:// works because it uses classic scripts), reports console errors,
// runs probe scripts and writes JPEG screenshots. Not part of the game or the submitted entry.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { join, resolve } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ROOT = resolve(import.meta.dirname, '..');
const PORT = 9333;

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(fn) {
    this.listeners.push(fn);
  }
}

async function launch() {
  const profile = join(ROOT, '.tools-profile');
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  const child = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,720',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--mute-audio',
    'about:blank',
  ], { stdio: 'ignore' });

  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((ok, bad) => { ws.addEventListener('open', ok); ws.addEventListener('error', bad); });
        return { child, cdp: new Cdp(ws) };
      }
    } catch {}
    await sleep(120);
  }
  child.kill();
  throw new Error('Chrome did not expose a page');
}

async function openPage(cdp, url) {
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await sleep(150);
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    return { error: result.exceptionDetails.exception?.description || result.exceptionDetails.text };
  }
  return { value: result.result.value };
}

async function waitReady(cdp, predicate, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const out = await evaluate(cdp, predicate);
    if (out.error) return out;
    if (out.value) return out;
    await sleep(150);
  }
  return { error: 'timeout waiting for ' + predicate };
}

async function screenshot(cdp, path, quality = 84) {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality });
  writeFileSync(path, Buffer.from(shot.data, 'base64'));
}

async function main() {
  const mode = process.argv[2] || 'capture';
  const { child, cdp } = await launch();
  const logs = [];
  cdp.on((msg) => {
    if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push(msg.params.type + ': ' + msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    } else if (msg.method === 'Log.entryAdded') {
      logs.push('LOG ' + msg.params.entry.level + ': ' + msg.params.entry.text);
    }
  });
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });

  try {
    if (mode === 'capture') {
      const shots = JSON.parse(await (await import('node:fs/promises')).readFile(join(ROOT, 'shots.json'), 'utf8'));
      for (const shot of shots) {
        const url = 'file:///' + join(ROOT, 'game', 'index.html').replaceAll('\\', '/') + shot.query;
        console.log('open', shot.query);
        await openPage(cdp, url);
        const ready = await waitReady(cdp, 'window.__shotReady === true');
        if (ready.error) {
          console.log('  not ready:', ready.error);
          const state = await evaluate(cdp, '({loading: document.getElementById("loading")?.textContent, hidden: document.getElementById("loading")?.hidden})');
          console.log('  state:', JSON.stringify(state));
        }
        await sleep(400);
        await screenshot(cdp, join(ROOT, 'screenshots', shot.name));
        console.log('  wrote', shot.name);
      }
    } else if (mode === 'probe') {
      const url = process.argv[3];
      await openPage(cdp, url);
      const ready = await waitReady(cdp, 'window.__shotReady === true || (window.SkyhollowGame && document.getElementById("loading").hidden)');
      console.log('ready:', JSON.stringify(ready));
      const script = process.argv[4];
      if (script) {
        const fs = await import('node:fs/promises');
        const code = await fs.readFile(script, 'utf8');
        const out = await evaluate(cdp, code);
        console.log('probe:', JSON.stringify(out, null, 2));
      }
      await sleep(300);
      await screenshot(cdp, join(ROOT, 'screenshots', '_probe.jpg'));
      console.log('wrote screenshots/_probe.jpg');
    } else if (mode === 'eval') {
      await openPage(cdp, process.argv[3]);
      const ready = await waitReady(cdp, '!!window.SkyhollowGame');
      console.log('ready:', JSON.stringify(ready));
      const out = await evaluate(cdp, process.argv[4]);
      console.log('eval:', JSON.stringify(out, null, 2));
      await sleep(300);
      await screenshot(cdp, join(ROOT, 'screenshots', '_probe.jpg'));
    }
    await sleep(200);
    if (logs.length) console.log('--- console ---\n' + logs.join('\n'));
    else console.log('no console output');
  } finally {
    child.kill();
    await sleep(300);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
