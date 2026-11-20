/** Protocol boundary tests use real loopback sockets; no Android/profile startup. */
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';

const implementation = await import('./g5-adb-transport.mjs').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const attach = (...args) => {
  assert.equal(typeof implementation.attachAdbSocket, 'function', 'Direct ADB transport implementation is missing');
  return implementation.attachAdbSocket(...args);
};

// Independently encode the documented 24-byte wire format, never using production helpers.
function packet(command, a = 0, b = 0, data = Buffer.alloc(0), change = {}) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const bytes = Buffer.alloc(24 + payload.length);
  bytes.write(command, 0, 'ascii'); bytes.writeUInt32LE(a, 4); bytes.writeUInt32LE(b, 8);
  bytes.writeUInt32LE(change.length ?? payload.length, 12);
  bytes.writeUInt32LE(change.checksum ?? [...payload].reduce((n, v) => n + v, 0), 16);
  bytes.writeUInt32LE(change.magic ?? ((bytes.readUInt32LE(0) ^ 0xffffffff) >>> 0), 20);
  payload.copy(bytes, 24); return bytes;
}
async function device(t, receive, { maxData = 4096, handshake = true, fragment = false } = {}) {
  const sockets = new Set(), packets = [];
  const server = net.createServer(socket => {
    sockets.add(socket); socket.on('error', () => {});
    let buffer = Buffer.alloc(0);
    const send = bytes => socket.write(bytes);
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 24 && buffer.length >= 24 + buffer.readUInt32LE(12)) {
        const size = buffer.readUInt32LE(12), p = { command: buffer.subarray(0, 4).toString(), a: buffer.readUInt32LE(4), b: buffer.readUInt32LE(8), data: Buffer.from(buffer.subarray(24, 24 + size)) };
        buffer = buffer.subarray(24 + size); packets.push(p);
        if (p.command === 'CNXN' && handshake) {
          const banner = packet('CNXN', 0x01000001, maxData, 'device::features=shell_v2,cmd\0');
          if (fragment) { send(banner.subarray(0, 9)); setTimeout(() => send(banner.subarray(9)), 5); }
          else send(banner);
        } else receive(p, send, socket);
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const socket = net.connect({ host: '127.0.0.1', port: server.address().port });
  socket.on('error', () => {});
  t.after(async () => { socket.destroy(); for (const peer of sockets) peer.destroy(); await new Promise(resolve => server.close(resolve)); });
  return { socket, packets };
}
function oneReply(text = '32\n') {
  let local;
  return (p, send) => {
    if (p.command === 'OPEN') { local = p.a; send(packet('OKAY', 17, local)); send(packet('WRTE', 17, local, text)); }
    else if (p.command === 'OKAY') send(packet('CLSE', 17, local));
  };
}

test('fragmented handshake still delivers actual exec output', async t => {
  const d = await device(t, oneReply(), { fragment: true });
  const client = await attach(d.socket, { timeoutMs: 500 });
  assert.equal((await client.run('exec:getprop ro.build.version.sdk')).toString(), '32\n');
  client.close();
});
test('UTF-8 split across wire frames is retained as complete bytes', async t => {
  const expected = Buffer.from('示意地图\n'); let local, part = 0;
  const d = await device(t, (p, send) => {
    if (p.command === 'OPEN') { local = p.a; send(packet('OKAY', 7, local)); send(packet('WRTE', 7, local, expected.subarray(0, 2))); }
    else if (p.command === 'OKAY' && part++ === 0) send(packet('WRTE', 7, local, expected.subarray(2)));
    else if (p.command === 'OKAY') send(packet('CLSE', 7, local));
  });
  const client = await attach(d.socket); assert.deepEqual(await client.run('exec:fixture'), expected); client.close();
});
test('interleaved streams do not exchange command results', async t => {
  const opened = [];
  const d = await device(t, (p, send) => {
    if (p.command === 'OPEN') {
      opened.push(p); send(packet('OKAY', p.a + 100, p.a));
      if (opened.length === 2) for (const o of [...opened].reverse()) send(packet('WRTE', o.a + 100, o.a, o.data.toString().includes('first') ? 'first-result' : 'second-result'));
    } else if (p.command === 'OKAY') send(packet('CLSE', p.b, p.a));
  });
  const client = await attach(d.socket);
  const [first, second] = await Promise.all([client.run('exec:first'), client.run('exec:second')]);
  assert.equal(first.toString(), 'first-result'); assert.equal(second.toString(), 'second-result'); client.close();
});
test('stdin is partitioned at negotiated maximum and waits for ACK', async t => {
  const pieces = []; let local, done = false;
  const d = await device(t, (p, send) => {
    if (p.command === 'OPEN') { local = p.a; send(packet('OKAY', 4, local)); }
    else if (p.command === 'WRTE') { pieces.push(p.data); send(packet('OKAY', 4, local)); if (Buffer.concat(pieces).length === 20) { done = true; send(packet('WRTE', 4, local, 'done\n')); } }
    else if (p.command === 'OKAY' && done) send(packet('CLSE', 4, local));
  }, { maxData: 8 });
  const client = await attach(d.socket);
  assert.equal((await client.run('exec:x', { input: Buffer.from('abcdefghijklmnopqrst') })).toString(), 'done\n');
  assert.deepEqual(pieces.map(p => p.length), [8, 8, 4]); assert.equal(Buffer.concat(pieces).toString(), 'abcdefghijklmnopqrst'); client.close();
});
test('announced frame over negotiated bound rejects before allocating payload', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('WRTE', 4, p.a, Buffer.alloc(0), { length: 4097 })); } });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:bound'), /bound|frame/i); client.close();
});
test('invalid wire magic fails handshake', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'CNXN') send(packet('CNXN', 0x01000001, 4096, 'device::\0', { magic: 0 })); }, { handshake: false });
  await assert.rejects(Promise.resolve().then(() => attach(d.socket, { timeoutMs: 200 })), /magic|protocol/i);
});
test('nonzero corrupt checksum never becomes exec output', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('WRTE', 4, p.a, 'corrupt', { checksum: 1 })); } });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:checksum'), /checksum|protocol/i); client.close();
});
test('unexpected authentication stops without transmitting keys', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'CNXN') send(packet('AUTH', 1, 0, Buffer.alloc(20, 3))); }, { handshake: false });
  await assert.rejects(Promise.resolve().then(() => attach(d.socket, { timeoutMs: 200 })), /authentication/i);
  assert.equal(d.packets.filter(p => p.command === 'AUTH').length, 0);
});
test('silent peer has a bounded handshake deadline', async t => {
  const d = await device(t, () => {}, { handshake: false });
  await assert.rejects(Promise.resolve().then(() => attach(d.socket, { timeoutMs: 60 })), /deadline|timeout/i);
});
test('peer close before OPEN acknowledgement rejects service', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') send(packet('CLSE', 0, p.a)); });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:missing'), /reject|closed/i); client.close();
});
test('disconnect rejects in-flight work without replaying OPEN', async t => {
  const d = await device(t, (p, send, socket) => { if (p.command === 'OPEN') { send(packet('OKAY', 6, p.a)); setTimeout(() => socket.destroy(), 5); } });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:once'), /closed|ended/i);
  assert.equal(d.packets.filter(p => p.command === 'OPEN').length, 1); client.close();
});
test('wrong remote stream identity cannot credit another operation', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('WRTE', 99, p.a, 'wrong')); } });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:identity'), /identity|stream/i); client.close();
});
test('partial payload remains subject to command deadline', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('WRTE', 4, p.a, 'half', { length: 10 })); } });
  const client = await attach(d.socket); await assert.rejects(client.run('exec:partial', { timeoutMs: 60 }), /deadline|timeout/i); client.close();
});
test('completed empty output is preserved without fabricated data', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('CLSE', 4, p.a)); } });
  const client = await attach(d.socket); assert.equal((await client.run('exec:empty')).length, 0); client.close();
});
test('refused reverse service is closed without opening a host endpoint', async t => {
  const d = await device(t, (p, send) => { if (p.command === 'OPEN') { send(packet('OKAY', 4, p.a)); send(packet('CLSE', 4, p.a)); send(packet('OPEN', 23, 0, 'tcp:outside-approved-scope\0')); } });
  const client = await attach(d.socket, { onReverse: () => false });
  // This independently initiated peer stream must receive CLSE, not OKAY.
  await client.run('exec:trigger');
  await new Promise(resolve => setTimeout(resolve, 20));
  const closed = d.packets.find(p => p.command === 'CLSE' && p.b === 23);
  assert.ok(closed); assert.equal(d.packets.some(p => p.command === 'OKAY' && p.b === 23), false); client.close();
});

async function smartBridge(t, client) {
  const module = await import('./g5-adb-bridge.mjs').catch(error => {
    if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
    throw error;
  });
  assert.equal(typeof module.createSmartBridge, 'function', 'Workspace smart bridge implementation is missing');
  const bridge = module.createSmartBridge(client);
  await new Promise(resolve => bridge.server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await bridge.close(); client.close(); });
  return async () => {
    const socket = net.connect({ host: '127.0.0.1', port: bridge.server.address().port });
    let data = Buffer.alloc(0), ended = false, wake;
    socket.on('data', chunk => { data = Buffer.concat([data, chunk]); wake?.(); wake = null; });
    socket.on('end', () => { ended = true; wake?.(); wake = null; });
    socket.on('error', () => { ended = true; wake?.(); wake = null; });
    t.after(() => socket.destroy());
    return {
      send(service) { const bytes = Buffer.from(service); socket.write(Buffer.concat([Buffer.from(bytes.length.toString(16).padStart(4, '0')), bytes])); },
      async take(count) { while (data.length < count) { if (ended) throw Error('Unexpected smart bridge EOF'); await new Promise(resolve => wake = resolve); } const result = data.subarray(0, count); data = data.subarray(count); return result; },
      async all() { while (!ended) await new Promise(resolve => wake = resolve); return data; },
      close() { socket.destroy(); }
    };
  };
}
test('smart bridge refuses every transport to an unapproved device', async t => {
  const d = await device(t, oneReply()); const client = await attach(d.socket);
  const connect = await smartBridge(t, client), peer = await connect();
  peer.send('host:transport:127.0.0.1:9999');
  assert.equal((await peer.take(4)).toString(), 'FAIL');
  const count = parseInt((await peer.take(4)).toString(), 16);
  assert.match((await peer.take(count)).toString(), /approved|target|scope/i); peer.close();
});
test('smart bridge retains complete binary shell-v2 stdout and exit frames', async t => {
  const expected = Buffer.from([1, 3, 0, 0, 0, 97, 98, 99, 3, 1, 0, 0, 0, 0]);
  const d = await device(t, oneReply(expected)); const client = await attach(d.socket);
  const connect = await smartBridge(t, client), peer = await connect();
  peer.send('host:transport:127.0.0.1:7555'); assert.equal((await peer.take(4)).toString(), 'OKAY');
  peer.send('shell,v2,raw:getprop ro.build.version.sdk'); assert.equal((await peer.take(4)).toString(), 'OKAY');
  assert.deepEqual(await peer.all(), expected);
});
test('smart bridge rejects non-owned forward port and non-AskWay PID', async t => {
  const d = await device(t, oneReply('777\n')); const client = await attach(d.socket);
  const connect = await smartBridge(t, client);
  for (const service of ['host-serial:127.0.0.1:7555:forward:tcp:1;jdwp:777', 'host-serial:127.0.0.1:7555:forward:tcp:65093;jdwp:999']) {
    const peer = await connect(); peer.send(service); assert.equal((await peer.take(4)).toString(), 'FAIL');
    const size = parseInt((await peer.take(4)).toString(), 16); assert.match((await peer.take(size)).toString(), /approved|port|PID|scope/i); peer.close();
  }
});
test('smart bridge rejects API reverse outside the approved port pair', async t => {
  const d = await device(t, oneReply()); const client = await attach(d.socket);
  const connect = await smartBridge(t, client), peer = await connect();
  peer.send('host:transport:127.0.0.1:7555'); assert.equal((await peer.take(4)).toString(), 'OKAY');
  peer.send('reverse:forward:tcp:1111;tcp:1111'); assert.equal((await peer.take(4)).toString(), 'FAIL');
});
test('smart bridge lists only owned forwards before precise cleanup', async t => {
  const d = await device(t, oneReply()); const client = await attach(d.socket);
  const connect = await smartBridge(t, client), peer = await connect();
  peer.send('host-serial:127.0.0.1:7555:list-forward'); assert.equal((await peer.take(4)).toString(), 'OKAY');
  assert.equal((await peer.take(4)).toString(), '0000'); peer.close();
});
