/**
 * Cheap compression for many small messages.
 *
 * ws compresses on zlib's thread pool: two trips to another thread and back per message, about 125 µs of CPU for a
 * 2 KB snapshot, plus some 100 KB of compressor state per connection. A party sends 30 such messages a second, so
 * that is most of what the server does. Compressing on the spot takes 35–50 µs, allows a better level, and the only
 * state is the last 8 KB sent: handed to zlib as a dictionary it does what "context takeover" does, and the browser
 * cannot tell the difference. Measured side by side in docs/HOSTING.md.
 *
 * It replaces two public methods of ws's PerMessageDeflate. Should a future version of ws no longer have them, nothing
 * is replaced and ws does the work its own way: slower, but correct.
 */
import { constants, deflateRawSync, inflateRawSync } from 'node:zlib';
import * as wsModule from 'ws';

const WINDOW_BITS = 13, WINDOW = 1 << WINDOW_BITS;
const TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff]);
const NOTHING = Buffer.alloc(0);
const LEVEL = 6;

type Done = (err: Error | null, data?: Buffer) => void;
interface Deflater {
  _isServer: boolean;
  _maxPayload: number;
  params: { server_max_window_bits?: number; client_no_context_takeover?: boolean };
  compress(data: Buffer | string, fin: boolean, done: Done): void;
  decompress(data: Buffer, fin: boolean, done: Done): void;
  cleanup(): void;
  /** Ours: the text the other side remembers, pieces of an unfinished incoming message, and whether the socket is gone. */
  sent?: Recent;
  parts?: Buffer[];
  over?: boolean;
}

/** The last WINDOW bytes of everything written to it. */
class Recent {
  private buf = Buffer.allocUnsafeSlow(WINDOW);
  private len = 0;
  push(data: Buffer) {
    if (data.length >= WINDOW) { data.copy(this.buf, 0, data.length - WINDOW); this.len = WINDOW; return; }
    const keep = Math.min(this.len, WINDOW - data.length);
    if (keep < this.len) this.buf.copyWithin(0, this.len - keep, this.len);
    data.copy(this.buf, keep);
    this.len = keep + data.length;
  }
  get bytes(): Buffer | undefined { return this.len ? this.buf.subarray(0, this.len) : undefined; }
}

/** Options for a WebSocketServer that uses this module. */
export const DEFLATE = {
  threshold: 0,
  // Browsers compress every message on its own, so nothing has to be remembered about what they sent.
  clientNoContextTakeover: true,
  zlibDeflateOptions: { level: 1, memLevel: 6 },
};

export function installFastDeflate(): boolean {
  const proto = (wsModule as any).PerMessageDeflate?.prototype as Deflater & { fast?: boolean } | undefined;
  if (!proto || typeof proto.compress !== 'function' || typeof proto.decompress !== 'function' || typeof proto.cleanup !== 'function') return false;
  if (proto.fast) return true;
  proto.fast = true;
  const { compress, decompress, cleanup } = proto;

  proto.compress = function (this: Deflater, data, fin, done) {
    const bits = Math.min(WINDOW_BITS, this.params?.server_max_window_bits ?? WINDOW_BITS);
    // Not our kind of message: a client (tests), a fragment, or a browser asking for a window zlib cannot do.
    if (!this._isServer || !fin || bits < 9) { compress.call(this, data, fin, done); return; }
    const text = typeof data === 'string' ? Buffer.from(data) : data;
    const sent = (this.sent ??= new Recent());
    const past = sent.bytes, room = 1 << bits;
    const out = deflateRawSync(text, { level: LEVEL, memLevel: 6, windowBits: bits, chunkSize: 2048, finishFlush: constants.Z_SYNC_FLUSH, dictionary: past && past.length > room ? past.subarray(past.length - room) : past });
    sent.push(text);
    done(null, out.subarray(0, out.length - TAIL.length));
  };

  proto.decompress = function (this: Deflater, data, fin, done) {
    if (!this._isServer || !this.params?.client_no_context_takeover) { decompress.call(this, data, fin, done); return; }
    let error: Error | null = null, text = NOTHING;
    if (!fin) (this.parts ??= []).push(Buffer.from(data));
    else {
      const parts = this.parts ? [...this.parts, data, TAIL] : [data, TAIL];
      this.parts = undefined;
      try { text = inflateRawSync(Buffer.concat(parts), { chunkSize: 1024, finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: this._maxPayload || undefined }); } catch (err) { error = err as Error; }
    }
    // The receiver counts on the answer coming later, never from inside this call.
    process.nextTick(() => { if (!this.over) { if (error) done(error); else done(null, text); } });
  };

  proto.cleanup = function (this: Deflater) { this.over = true; this.sent = undefined; this.parts = undefined; cleanup.call(this); };
  return true;
}
