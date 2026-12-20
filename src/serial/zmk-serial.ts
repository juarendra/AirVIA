import type { ZmkRawTransport } from '../ble/zmk-gatt';

type WebSerialPort = {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  open(opts: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
};

export class ZmkSerialTransport implements ZmkRawTransport {
  label = 'ZMK USB';
  transportKind: 'serial' = 'serial';
  onChunk: ((chunk: Uint8Array) => void) | null = null;
  onDisconnect: (() => void) | null = null;

  #port: WebSerialPort | null = null;
  #reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  #writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  #active = false;

  async connect(): Promise<void> {
    const api = (navigator as Navigator & { serial?: { requestPort(opts?: object): Promise<WebSerialPort> } }).serial;
    if (!api) {
      throw new Error('Web Serial is not supported in this browser. Use Chrome or Edge.');
    }

    const port = await api.requestPort({});
    await port.open({ baudRate: 12500 });
    if (!port.readable || !port.writable) {
      throw new Error('ZMK serial port missing readable/writable streams');
    }

    const info = port.getInfo?.();
    this.label = info?.usbVendorId
      ? `ZMK USB (${info.usbVendorId.toString(16).toUpperCase()}:${(info.usbProductId ?? 0).toString(16).toUpperCase()})`
      : 'ZMK USB Serial';

    this.#port = port;
    this.#reader = port.readable.getReader();
    this.#writer = port.writable.getWriter();
    this.#active = true;
    void this.#readLoop();
  }

  async #readLoop(): Promise<void> {
    if (!this.#reader) return;
    try {
      while (this.#active) {
        const { done, value } = await this.#reader.read();
        if (done) break;
        if (value) this.onChunk?.(value);
      }
    } catch {
      /* port disconnected */
    } finally {
      if (this.#active) {
        this.#active = false;
        this.onDisconnect?.();
      }
    }
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.#writer || !this.#active) throw new Error('ZMK Serial not connected');
    await this.#writer.write(data);
  }

  async disconnect(): Promise<void> {
    this.#active = false;
    try { await this.#reader?.cancel(); } catch { /* ignore */ }
    try { this.#reader?.releaseLock(); } catch { /* ignore */ }
    try { this.#writer?.releaseLock(); } catch { /* ignore */ }
    try { await this.#port?.close(); } catch { /* ignore */ }
    this.#reader = null;
    this.#writer = null;
    this.#port = null;
  }
}
