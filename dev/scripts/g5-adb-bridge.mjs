/** Local compatibility endpoint for G5 helpers. Direct adbd only, one approved MuMu. */
import net from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { connectApprovedMuMu } from './g5-adb-transport.mjs';

const SERIAL = '127.0.0.1:7555', API = 65092, JDWP = 65093;
const lengthText = value => { const b = Buffer.from(value); return Buffer.concat([Buffer.from(b.length.toString(16).padStart(4, '0')), b]); };
function reverseText(bytes) {
  let text = bytes.toString('utf8');
  if (text.startsWith('FAIL')) throw Error('Approved reverse operation was rejected');
  if (text.startsWith('OKAY')) text = text.slice(4);
  if (/^[0-9a-f]{4}/i.test(text)) { const n = parseInt(text.slice(0, 4), 16); if (text.length < n + 4) throw Error('Truncated reverse response'); text = text.slice(4, 4 + n); }
  return text;
}

export function createSmartBridge(client) {
  const sockets = new Set(), forwarded = new Set(); let forwardServer, forwardPid, reverseOwned = false, closing = false;
  const ownSocket = socket => { sockets.add(socket); socket.on('error', () => {}); socket.on('close', () => sockets.delete(socket)); return socket; };
  client.onReverse = (service, stream) => {
    if (!reverseOwned || !['tcp:65092', 'tcp:localhost:65092', 'tcp:127.0.0.1:65092'].includes(service)) return false;
    const target = ownSocket(net.connect({ host: '127.0.0.1', port: API }));
    target.on('error', () => stream.destroy(Error('Approved API endpoint unavailable')));
    stream.on('error', () => target.destroy()); stream.on('end', () => target.end());
    target.on('close', () => stream.destroy()); target.pipe(stream); stream.pipe(target); return true;
  };
  async function removeForward() {
    for (const socket of forwarded) socket.destroy(); forwarded.clear();
    if (forwardServer) { const old = forwardServer; forwardServer = null; await new Promise(resolve => old.close(resolve)); }
    forwardPid = null;
  }
  async function setForward(pid) {
    const actual = (await client.run('exec:pidof com.askway.app')).toString().trim().split(/\s+/);
    if (!actual.includes(pid)) throw Error('Requested JDWP PID is outside AskWay scope');
    if (forwardServer) { for (const socket of forwarded) socket.destroy(); forwardPid = pid; return; }
    forwardPid = pid;
    forwardServer = net.createServer({ allowHalfOpen: true }, async socket => {
      forwarded.add(socket); socket.on('error', () => {}); socket.on('close', () => forwarded.delete(socket));
      let stream;
      try {
        stream = await client.open('jdwp:' + forwardPid, { timeoutMs: 0 });
        stream.on('error', () => socket.destroy()); stream.on('end', () => socket.end());
        socket.on('close', () => stream.destroy()); socket.pipe(stream); stream.pipe(socket);
      } catch { socket.destroy(); stream?.destroy(); }
    });
    await new Promise((resolve, reject) => { forwardServer.once('error', () => reject(Error('Approved JDWP port is unavailable'))); forwardServer.listen(JDWP, '127.0.0.1', resolve); });
  }
  async function removeReverse() {
    if (!reverseOwned || client.closed) return;
    reverseText(await client.run('reverse:killforward:tcp:65092')); reverseOwned = false;
  }
  const server = net.createServer({ allowHalfOpen: true }, socket => {
    ownSocket(socket); socket.setTimeout(120000, () => socket.destroy());
    let buffer = Buffer.alloc(0), processing = false, transported = false, streaming = false, activeStream;
    const fail = message => { if (!socket.destroyed) socket.end(Buffer.concat([Buffer.from('FAIL'), lengthText(message)])); };
    const text = value => socket.end(Buffer.concat([Buffer.from('OKAY'), lengthText(value)]));
    async function request(service) {
      if (service.includes('\0') || closing || client.closed) throw Error('Explicit active bridge service required');
      if (service === 'host:version') return text('0029');
      if (service === 'host:devices') return text(SERIAL + '\tdevice\n');
      if (service === 'host:connect:' + SERIAL) return text('connected to ' + SERIAL);
      if (service === 'host-serial:' + SERIAL + ':get-state') return text('device');
      if (service === 'host:transport:' + SERIAL) { transported = true; socket.write('OKAY'); return; }
      if (service === 'host-serial:' + SERIAL + ':list-forward') return text(forwardServer ? SERIAL + ' tcp:65093 jdwp:' + forwardPid + '\n' : '');
      if (service === 'host-serial:' + SERIAL + ':killforward:tcp:65093') { await removeForward(); socket.end('OKAYOKAY'); return; }
      if (service.startsWith('host-serial:' + SERIAL + ':forward:')) {
        const match = /^host-serial:127\.0\.0\.1:7555:forward:tcp:65093;jdwp:([1-9]\d*)$/.exec(service);
        if (!match) throw Error('Only the approved JDWP port and AskWay PID are allowed');
        await setForward(match[1]); socket.end('OKAYOKAY'); return;
      }
      if (!transported) throw Error('Only the approved MuMu target is allowed');
      if (service === 'reverse:list-forward') {
        const rows = reverseText(await client.run(service)).split(/\r?\n/).filter(line => /(?:^|\s)tcp:65092(?:\s|$)/.test(line));
        socket.end(Buffer.concat([Buffer.from('OKAY'), lengthText(rows.join('\n'))])); return;
      }
      if (service === 'reverse:killforward:tcp:65092') { await removeReverse(); socket.end('OKAYOKAY'); return; }
      if (service === 'reverse:forward:tcp:65092;tcp:65092') {
        if (!reverseOwned) {
          const old = reverseText(await client.run('reverse:list-forward'));
          if (/(?:^|\s)tcp:65092(?:\s|$)/.test(old)) throw Error('Approved API reverse already exists without this owner');
          reverseOwned = true;
          try { reverseText(await client.run(service)); } catch (error) { reverseOwned = false; throw error; }
        }
        socket.end('OKAYOKAY'); return;
      }
      if (!service.startsWith('exec:') && !service.startsWith('shell,v2,raw:')) throw Error('Service is outside the approved bridge scope');
      activeStream = await client.open(service, { timeoutMs: 120000 }); streaming = true;
      activeStream.on('error', () => socket.destroy()); activeStream.on('end', () => socket.end());
      socket.on('close', () => activeStream.destroy());
      socket.write('OKAY');
      if (buffer.length) { activeStream.write(buffer); buffer = Buffer.alloc(0); }
      socket.pipe(activeStream); activeStream.pipe(socket);
    }
    async function drain() {
      if (processing || streaming) return; processing = true;
      try {
        while (!streaming && buffer.length >= 4) {
          const header = buffer.subarray(0, 4).toString(); if (!/^[0-9a-f]{4}$/i.test(header)) throw Error('Invalid bounded bridge request');
          const length = parseInt(header, 16); if (!length) throw Error('Explicit bridge request required');
          if (buffer.length < 4 + length) break;
          const service = buffer.subarray(4, 4 + length).toString('utf8'); buffer = buffer.subarray(4 + length);
          await request(service);
        }
      } catch (error) { fail(error.message); }
      finally { processing = false; }
    }
    socket.on('data', chunk => {
      if (streaming) return;
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > 65539) { fail('Bounded bridge request exceeded'); return; }
      void drain();
    });
  });
  return {
    server,
    state: () => ({ target: SERIAL, apiReverseOwned: reverseOwned, jdwpForwardOwned: !!forwardServer, jdwpPid: forwardPid ?? null }),
    async close() {
      if (closing) return; closing = true;
      try { await removeReverse(); } finally {
        await removeForward(); for (const socket of sockets) socket.destroy();
        if (server.listening) await new Promise(resolve => server.close(resolve));
      }
    }
  };
}

async function main() {
  const dev = resolve(dirname(fileURLToPath(import.meta.url)), '..'), workspace = resolve(dev, '../..');
  const name = process.argv[2]; if (!/^adb-direct-host-[a-z0-9-]+$/.test(name ?? '')) throw Error('Fresh G5 bridge run name required');
  const run = resolve(workspace, '.agent_tmp/askway-g5/device', name);
  const safe = p => { if (!p.startsWith(workspace + sep)) throw Error('Workspace output required'); for (let a = p; a.startsWith(workspace + sep); a = dirname(a)) if (existsSync(a) && (lstatSync(a).isSymbolicLink() || !realpathSync(a).startsWith(realpathSync(workspace) + sep))) throw Error('Linked bridge path refused'); return p; };
  safe(run); if (existsSync(run)) throw Error('Never overwrite bridge evidence'); mkdirSync(run);
  const write = (file, value) => writeFileSync(safe(resolve(run, file)), JSON.stringify(value, null, 2) + '\n');
  const auth = JSON.parse(readFileSync(safe(resolve(workspace, '.agent_tmp/askway-g5/device/authorization-001.json')), 'utf8').replace(/^\uFEFF/, ''));
  if (auth.expectedSerial !== SERIAL || !auth.installationApproval || !auth.scopeApproval) throw Error('Exact recorded G5 authorization required');
  const machine = readFileSync('D:/Program Files/Netease/MuMuPlayer/vms/MuMuPlayerGlobal-12.0-1/MuMuPlayerGlobal-12.0-1.nemu', 'utf8');
  if (!machine.includes('614a875e-c63d-2d4e-1000-000000000001') || !machine.includes('hostport="7555" guestport="5555"')) throw Error('Approved MuMu identity mismatch');
  const client = await connectApprovedMuMu(); let bridge;
  try {
    const release = (await client.run('exec:getprop ro.build.version.release')).toString().trim();
    const api = (await client.run('exec:getprop ro.build.version.sdk')).toString().trim();
    const path = (await client.run('exec:pm path com.askway.app')).toString().trim();
    if (release !== '12' || api !== '32' || !/^package:\/data\/app\/[\w/=.+~\-]+\/base\.apk$/.test(path)) throw Error('Approved application identity mismatch');
    const installedSha = (await client.run('exec:sha256sum ' + path.slice(8))).toString().split(/\s+/)[0];
    const expected = JSON.parse(readFileSync(safe(resolve(workspace, '.agent_tmp/askway-g5/device/active-payload.json')), 'utf8')).installedSha;
    if (installedSha !== expected) throw Error('Installed G5 payload differs from the recorded candidate');
    bridge = createSmartBridge(client);
    await new Promise((resolve, reject) => { bridge.server.once('error', () => reject(Error('Approved bridge port is unavailable'))); bridge.server.listen(65091, '127.0.0.1', resolve); });
    const record = { pid: process.pid, port: 65091, target: SERIAL, release, api, installedSha, startedAt: new Date().toISOString(), nativeBinaryStarted: false, profileInitialized: false };
    write('ownership.json', record); console.log(JSON.stringify({ status: 'BRIDGE_READY', ...record }));
    const lines = createInterface({ input: process.stdin, terminal: false });
    const stop = async () => { lines.close(); const before = bridge.state(); await bridge.close(); client.close(); write('stopped.json', { pid: process.pid, endedAt: new Date().toISOString(), before, closedOwnObjects: true }); console.log(JSON.stringify({ status: 'BRIDGE_STOPPED', pid: process.pid })); process.exit(0); };
    lines.on('line', line => { if (line.trim() === 'quit') void stop(); else if (line.trim() === 'status') console.log(JSON.stringify({ status: 'BRIDGE_STATE', ...bridge.state() })); });
    process.once('SIGINT', () => void stop()); process.once('SIGTERM', () => void stop());
  } catch (error) { await bridge?.close(); client.close(); write('failed.json', { passed: false, recordedAt: new Date().toISOString(), error: error.message }); throw error; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
