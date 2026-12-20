import { type RawPacket, PACKET_SIZE } from '../core/protocol';
import { type CommandRequest } from '../core/commands';
import { PacketQueue } from '../ble/queue';
import type { Transport, TransportState } from '../ble/transport';

export const VIA_RAW_HID_USAGE_PAGE = 0xFF60;
export const VIA_RAW_HID_USAGE = 0x61;

/**
 * WebHID transport for USB VIA (v9–v13) and Vial (v1–v6) keyboards.
 * Implements the same `Transport` contract as `BLETransport` so the entire
 * VIA/Vial command queue, synchronizer, and editors work identically over USB.
 */
export class WebHIDTransport implements Transport {
  onResponse: ((pkt: RawPacket) => void) | null = null;
  onStateChange: ((s: TransportState) => void) | null = null;

  #state: TransportState = 'disconnected';
  #device: HIDDevice | null = null;
  #queue = new PacketQueue({ retries: 3, maxDepth: 16 });
  #timeoutId: ReturnType<typeof setTimeout> | null = null;
  #onInputReportBound: ((ev: HIDInputReportEvent) => void) | null = null;
  #onDisconnectBound: ((ev: Event) => void) | null = null;

  get state(): TransportState {
    return this.#state;
  }

  get device(): HIDDevice | null {
    return this.#device;
  }

  get vendorId(): number {
    return this.#device?.vendorId ?? 0;
  }

  get productId(): number {
    return this.#device?.productId ?? 0;
  }

  get productName(): string {
    return this.#device?.productName ?? '';
  }

  #setState(s: TransportState) {
    this.#state = s;
    this.onStateChange?.(s);
  }

  async connect(): Promise<void> {
    if (!navigator.hid) {
      throw new Error('WebHID is not supported in this browser. Use Chrome or Edge.');
    }
    this.#setState('connecting');

    try {
      const devices = await navigator.hid.requestDevice({
        filters: [{ usagePage: VIA_RAW_HID_USAGE_PAGE, usage: VIA_RAW_HID_USAGE }],
      });
      const device = devices[0];
      if (!device) {
        this.#setState('disconnected');
        throw new Error('No HID device selected');
      }

      if (!device.opened) {
        await device.open();
      }

      this.#device = device;
      this.#onInputReportBound = (ev: HIDInputReportEvent) => this.#onInputReport(ev);
      device.addEventListener('inputreport', this.#onInputReportBound);

      this.#onDisconnectBound = (ev: Event) => {
        const hidEv = ev as Event & { device?: HIDDevice };
        if (hidEv.device === this.#device) {
          void this.#handleUnexpectedDisconnect();
        }
      };
      navigator.hid.addEventListener('disconnect', this.#onDisconnectBound);

      this.#setState('connected');
    } catch (err) {
      await this.#cleanup();
      if (this.#state !== 'disconnected') this.#setState('error');
      throw err;
    }
  }

  async #handleUnexpectedDisconnect(): Promise<void> {
    await this.#cleanup();
    if (this.#state !== 'error') this.#setState('disconnected');
  }

  async #cleanup(): Promise<void> {
    this.#clearTimeout();
    this.#queue.clear();
    if (this.#device && this.#onInputReportBound) {
      this.#device.removeEventListener('inputreport', this.#onInputReportBound);
    }
    if (navigator.hid && this.#onDisconnectBound) {
      navigator.hid.removeEventListener('disconnect', this.#onDisconnectBound);
    }
    try {
      if (this.#device?.opened) await this.#device.close();
    } catch {
      /* already closed */
    }
    this.#device = null;
    this.#onInputReportBound = null;
    this.#onDisconnectBound = null;
  }

  async disconnect(): Promise<void> {
    await this.#cleanup();
    this.#setState('disconnected');
  }

  async writePacket(packet: RawPacket): Promise<void> {
    if (!this.#device || !this.#device.opened) throw new Error('HID device not connected');
    const buf = new Uint8Array(PACKET_SIZE);
    for (let i = 0; i < Math.min(packet.length, PACKET_SIZE); i++) {
      buf[i] = packet[i]!;
    }
    await this.#device.sendReport(0, buf);
  }

  async readInfo(): Promise<RawPacket | null> {
    if (!this.#device) return null;
    // Synthesize AirVIA-compatible info frame: [0..3]=0, [4..]=UTF-8 productName
    const name = this.#device.productName || 'USB Keyboard';
    const pkt = new Array<number>(PACKET_SIZE).fill(0);
    for (let i = 0; i < name.length && 4 + i < PACKET_SIZE; i++) {
      pkt[4 + i] = name.charCodeAt(i) & 0xff;
    }
    return pkt;
  }

  async sendCommand(request: CommandRequest): Promise<RawPacket> {
    return new Promise<RawPacket>((resolve, reject) => {
      const proxyRequest: CommandRequest = {
        ...request,
        resolve: (val: unknown) => {
          this.#clearTimeout();
          resolve(val as RawPacket);
        },
        reject: (err: Error) => {
          this.#clearTimeout();
          reject(err);
        },
      };

      try {
        this.#queue.enqueue(proxyRequest);
        this.#flush().catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  #onInputReport(ev: HIDInputReportEvent): void {
    if (this.#state !== 'connected') return;
    const dv = ev.data;
    if (!dv || dv.byteLength === 0) return;
    const packet: RawPacket = new Array<number>(PACKET_SIZE).fill(0);
    for (let i = 0; i < Math.min(dv.byteLength, PACKET_SIZE); i++) {
      packet[i] = dv.getUint8(i);
    }
    this.#queue.handleResponse(packet);
    void this.#flush();
    this.onResponse?.(packet);
  }

  async #flush(): Promise<void> {
    const pktReq = this.#queue.takeForSend();
    if (!pktReq || !this.#device) return;

    try {
      await this.writePacket(pktReq);
      this.#queue.markSent();
    } catch (err) {
      this.#queue.handleError(err instanceof Error ? err : new Error('HID sendReport failed'));
      void this.#flush();
      return;
    }

    this.#clearTimeout();
    const interval = Math.min(500, this.#queue.currentTimeoutMs);
    this.#timeoutId = setTimeout(() => {
      const retried = this.#queue.retry();
      if (retried) {
        void this.#flush();
      }
    }, interval);
  }

  #clearTimeout(): void {
    if (this.#timeoutId !== null) {
      clearTimeout(this.#timeoutId);
      this.#timeoutId = null;
    }
  }
}
