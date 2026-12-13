/** Workspace-only transport for the already approved, running MuMu adbd. No native/profile startup. */
import net from 'node:net';
import { Duplex } from 'node:stream';

const MAX_FRAME = 1024 * 1024, MAX_OUTPUT = 128 * 1024 * 1024;
function frame(command, a, b, data = Buffer.alloc(0)) {
  const bytes = Buffer.alloc(24 + data.length);
  bytes.write(command, 0, 'ascii'); bytes.writeUInt32LE(a >>> 0, 4); bytes.writeUInt32LE(b >>> 0, 8);
  bytes.writeUInt32LE(data.length, 12); bytes.writeUInt32LE(0, 16);
  bytes.writeUInt32LE((bytes.readUInt32LE(0) ^ 0xffffffff) >>> 0, 20); data.copy(bytes, 24); return bytes;
}
function deadline(value) {
  if (!Number.isInteger(value) || value < 0 || value > 120000) throw Error('Bounded ADB deadline required');
  return value;
}

class AdbStream extends Duplex {
  constructor(connection, id, service, timeoutMs, remoteId = null) {
    super({ allowHalfOpen: true });
    this.connection = connection; this.localId = id; this.remoteId = remoteId;
    this.service = service; this.remoteEnded = false; this.received = 0; this.waitingAck = false; this.readAck = false;
    this.opened = new Promise((resolve, reject) => { this.resolveOpen = resolve; this.rejectOpen = reject; });
    this.opened.catch(() => {}); this.on('error', () => {});
    if (timeoutMs) this.timer = setTimeout(() => this.destroy(Error('ADB command deadline exceeded')), timeoutMs);
    if (remoteId !== null) this.resolveOpen(this);
  }
  _read() {
    if (this.readAck && !this.remoteEnded) { this.readAck = false; this.connection.send('OKAY', this.localId, this.remoteId); }
  }
  _write(chunk, encoding, callback) {
    if (this.remoteEnded || this.remoteId === null) return callback(Error('ADB stream is closed'));
    this.writing = { bytes: Buffer.from(chunk), offset: 0, callback }; this.sendNext();
  }
  sendNext() {
    if (!this.writing || this.waitingAck) return;
    if (this.writing.offset >= this.writing.bytes.length) {
      const done = this.writing.callback; this.writing = null; done(); return;
    }
    const end = Math.min(this.writing.offset + this.connection.maxData, this.writing.bytes.length);
    const payload = this.writing.bytes.subarray(this.writing.offset, end); this.writing.offset = end; this.waitingAck = true;
    this.connection.send('WRTE', this.localId, this.remoteId, payload);
  }
  _final(callback) { callback(); }
  _destroy(error, callback) {
    clearTimeout(this.timer);
    this.rejectOpen(error ?? Error('ADB stream closed before acknowledgement'));
    if (this.writing) { const done = this.writing.callback; this.writing = null; done(error ?? Error('ADB stream closed during input')); }
    if (!this.remoteEnded && !this.connection.closed && this.remoteId !== null) this.connection.send('CLSE', this.localId, this.remoteId);
    this.remoteEnded = true; this.connection.streams.delete(this.localId); callback(error);
  }
  acknowledge(remoteId) {
    if (this.remoteId === null) { this.remoteId = remoteId; this.resolveOpen(this); return; }
    if (this.remoteId !== remoteId) throw Error('ADB stream identity mismatch');
    if (!this.waitingAck) throw Error('Unexpected ADB stream acknowledgement');
    this.waitingAck = false; this.sendNext();
  }
  receive(remoteId, payload) {
    if (this.remoteId !== remoteId || this.remoteEnded) throw Error('ADB stream identity mismatch');
    this.received += payload.length;
    if (this.received > MAX_OUTPUT) return this.destroy(Error('Bounded ADB output exceeded'));
    if (this.push(payload)) this.connection.send('OKAY', this.localId, this.remoteId);
    else this.readAck = true;
  }
  finish(remoteId) {
    clearTimeout(this.timer);
    if (this.remoteId === null) return this.destroy(Error('ADB service rejected before acknowledgement'));
    if (remoteId !== this.remoteId) throw Error('ADB stream identity mismatch');
    if (this.writing) return this.destroy(Error('ADB stream closed during input'));
    this.remoteEnded = true; this.connection.send('CLSE', this.localId, this.remoteId);
    this.connection.streams.delete(this.localId); this.push(null);
  }
}

class AdbConnection {
  constructor(socket, options) {
    this.socket = socket; this.buffer = Buffer.alloc(0); this.closed = false; this.connected = false;
    this.maxData = MAX_FRAME; this.streams = new Map(); this.nextId = 1; this.onReverse = options.onReverse ?? (() => false);
    this.ready = new Promise((resolve, reject) => { this.resolveReady = resolve; this.rejectReady = reject; });
    this.timer = setTimeout(() => this.fail(Error('ADB handshake deadline exceeded')), deadline(options.timeoutMs ?? 5000));
    socket.on('error', () => this.fail(Error('ADB connection closed')));
    socket.on('end', () => this.fail(Error('ADB connection ended')));
    socket.on('close', () => { if (!this.closed) this.fail(Error('ADB connection closed')); });
    socket.on('data', chunk => { try { this.consume(chunk); } catch (error) { this.fail(error); } });
    const start = () => this.send('CNXN', 0x01000001, 262144, Buffer.from('host::features=shell_v2,cmd\0'));
    if (socket.connecting) socket.once('connect', start); else start();
  }
  send(command, a, b, payload = Buffer.alloc(0)) {
    if (!this.closed) this.socket.write(frame(command, a, b, payload));
  }
  fail(error) {
    if (this.closed) return; this.closed = true; clearTimeout(this.timer); this.rejectReady(error);
    for (const stream of [...this.streams.values()]) stream.destroy(error);
    this.streams.clear(); this.socket.destroy();
  }
  close() { this.fail(Error('ADB connection closed')); }
  consume(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 24) {
      const command = this.buffer.subarray(0, 4).toString('ascii'), value = this.buffer.readUInt32LE(0);
      if (!['CNXN', 'OPEN', 'OKAY', 'WRTE', 'CLSE', 'AUTH'].includes(command) || this.buffer.readUInt32LE(20) !== ((value ^ 0xffffffff) >>> 0)) throw Error('Invalid ADB protocol magic');
      const length = this.buffer.readUInt32LE(12);
      if (length > (this.connected ? this.maxData : MAX_FRAME)) throw Error('ADB frame exceeds negotiated bound');
      if (this.buffer.length < 24 + length) break;
      const a = this.buffer.readUInt32LE(4), b = this.buffer.readUInt32LE(8), checksum = this.buffer.readUInt32LE(16);
      const payload = Buffer.from(this.buffer.subarray(24, 24 + length)); this.buffer = this.buffer.subarray(24 + length);
      if (checksum && checksum !== [...payload].reduce((n, v) => (n + v) >>> 0, 0)) throw Error('Invalid ADB protocol checksum');
      this.receive(command, a, b, payload);
    }
  }
  receive(command, a, b, payload) {
    if (command === 'AUTH') throw Error('Unexpected ADB authentication; no keys transmitted');
    if (!this.connected) {
      if (command !== 'CNXN' || a < 0x01000000 || b < 1 || b > MAX_FRAME) throw Error('Invalid ADB handshake');
      this.connected = true; this.maxData = b; this.protocolVersion = a;
      this.features = (payload.toString('utf8').match(/features=([^;\0]*)/)?.[1] ?? '').split(',');
      clearTimeout(this.timer); this.resolveReady(this); return;
    }
    if (command === 'CNXN') throw Error('Unexpected ADB reinitialization');
    if (command === 'OPEN') {
      if (b !== 0 || a === 0 || payload.at(-1) !== 0) throw Error('Invalid reverse ADB stream');
      const service = payload.subarray(0, -1).toString('utf8');
      const stream = new AdbStream(this, this.nextId++, service, 0, a);
      let accepted = false;
      try { accepted = this.onReverse(service, stream) === true; } catch { accepted = false; }
      if (!accepted) { stream.remoteEnded = true; stream.destroy(); this.send('CLSE', 0, a); return; }
      this.streams.set(stream.localId, stream); this.send('OKAY', stream.localId, a); return;
    }
    const stream = this.streams.get(b);
    if (!stream) { if (command === 'CLSE') return; throw Error('Unknown ADB stream identity'); }
    if (command === 'OKAY') { if (payload.length || a === 0) throw Error('Invalid ADB acknowledgement'); stream.acknowledge(a); }
    else if (command === 'WRTE') stream.receive(a, payload);
    else if (command === 'CLSE') stream.finish(a);
    else throw Error('Unsupported ADB protocol command');
  }
  async open(service, options = {}) {
    if (!this.connected || this.closed) throw Error('ADB connection is closed');
    if (typeof service !== 'string' || !service || service.includes('\0')) throw Error('Explicit ADB service required');
    const bytes = Buffer.from(service + '\0'); if (bytes.length > this.maxData) throw Error('ADB service exceeds negotiated bound');
    const duration = deadline(options.timeoutMs ?? 30000);
    if (duration === 0 && !/^jdwp:\d+$/.test(service)) throw Error('Only an owned JDWP stream may have no idle deadline');
    const stream = new AdbStream(this, this.nextId++, service, duration); this.streams.set(stream.localId, stream);
    this.send('OPEN', stream.localId, 0, bytes); return stream.opened;
  }
  async run(service, options = {}) {
    const stream = await this.open(service, options), pieces = [];
    const collect = (async () => { for await (const chunk of stream) pieces.push(chunk); return Buffer.concat(pieces); })();
    if (options.input !== undefined) {
      try { await new Promise((resolve, reject) => stream.write(Buffer.from(options.input), error => error ? reject(error) : resolve())); }
      catch (error) { stream.destroy(error); await collect.catch(() => {}); throw error; }
    }
    stream.end(); return collect;
  }
}

export function attachAdbSocket(socket, options = {}) {
  if (!(socket instanceof net.Socket)) throw Error('A real TCP socket is required');
  return new AdbConnection(socket, options).ready;
}
export function connectApprovedMuMu(options = {}) {
  const socket = net.connect({ host: '127.0.0.1', port: 7555 });
  return attachAdbSocket(socket, options);
}
