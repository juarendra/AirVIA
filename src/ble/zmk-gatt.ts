export const ZMK_STUDIO_SERVICE_UUID = '00000000-0196-6107-c967-c5cfb1c2482a';
export const ZMK_STUDIO_RPC_CHAR_UUID = '00000001-0196-6107-c967-c5cfb1c2482a';

export type ZmkRawTransport = {
  label: string;
  transportKind: 'ble' | 'serial' | 'simulator';
  onChunk: ((chunk: Uint8Array) => void) | null;
  onDisconnect: (() => void) | null;
  write(data: Uint8Array): Promise<void>;
  disconnect(): Promise<void>;
};

export class ZmkGattTransport implements ZmkRawTransport {
  label = 'ZMK BLE';
  transportKind: 'ble' = 'ble';
  onChunk: ((chunk: Uint8Array) => void) | null = null;
  onDisconnect: (() => void) | null = null;

  #device: BluetoothDevice | null = null;
  #char: BluetoothRemoteGATTCharacteristic | null = null;
  #onValueChanged: ((ev: Event) => void) | null = null;
  #onGattDisconnect: (() => void) | null = null;

  async connect(): Promise<void> {
    if (!navigator.bluetooth) {
      throw new Error('Web Bluetooth is not supported in this browser. Use Chrome or Edge.');
    }
    const dev = await navigator.bluetooth.requestDevice({
      filters: [{ services: [ZMK_STUDIO_SERVICE_UUID] }],
      optionalServices: [ZMK_STUDIO_SERVICE_UUID],
    });
    if (!dev.gatt) throw new Error('Selected BLE device has no GATT server');

    this.#device = dev;
    this.label = dev.name || 'ZMK Keyboard';

    if (!dev.gatt.connected) {
      await dev.gatt.connect();
    }

    const svc = await dev.gatt.getPrimaryService(ZMK_STUDIO_SERVICE_UUID);
    const char = await svc.getCharacteristic(ZMK_STUDIO_RPC_CHAR_UUID);
    this.#char = char;

    try { await char.stopNotifications(); } catch { /* ignore */ }
    await char.startNotifications();

    this.#onValueChanged = (ev: Event) => {
      const dv = (ev.target as unknown as BluetoothRemoteGATTCharacteristic)?.value;
      if (!dv) return;
      this.onChunk?.(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
    };
    char.addEventListener('characteristicvaluechanged', this.#onValueChanged);

    this.#onGattDisconnect = () => {
      this.#cleanupListeners();
      this.onDisconnect?.();
    };
    dev.addEventListener('gattserverdisconnected', this.#onGattDisconnect);
  }

  async write(data: Uint8Array): Promise<void> {
    if (!this.#char) throw new Error('ZMK BLE not connected');
    // Split large writes safely across BLE ATT MTU payloads (~20-128B)
    const MTU = 20;
    for (let i = 0; i < data.byteLength; i += MTU) {
      await this.#char.writeValueWithoutResponse(data.slice(i, Math.min(i + MTU, data.byteLength)));
    }
  }

  #cleanupListeners(): void {
    if (this.#char && this.#onValueChanged) {
      this.#char.removeEventListener('characteristicvaluechanged', this.#onValueChanged);
    }
    if (this.#device && this.#onGattDisconnect) {
      this.#device.removeEventListener('gattserverdisconnected', this.#onGattDisconnect);
    }
    this.#onValueChanged = null;
    this.#onGattDisconnect = null;
    this.#char = null;
  }

  async disconnect(): Promise<void> {
    this.#cleanupListeners();
    try { this.#device?.gatt?.disconnect(); } catch { /* ignore */ }
    this.#device = null;
  }
}
