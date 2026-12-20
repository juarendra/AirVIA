declare class BluetoothRemoteGATTCharacteristic {
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic | void>;
  stopNotifications(): Promise<BluetoothRemoteGATTCharacteristic | void>;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  writeValueWithoutResponse(data: BufferSource): Promise<void>;
  readValue(): Promise<DataView>;
  value: DataView | null;
}

declare class BluetoothRemoteGATTService {
  getCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristic>;
}

declare class BluetoothRemoteGATTServer {
  readonly connected: boolean;
  getPrimaryService(uuid: string): Promise<BluetoothRemoteGATTService>;
  disconnect(): void;
  connect(): Promise<BluetoothRemoteGATTServer>;
}

interface BluetoothDevice {
  readonly id?: string;
  readonly name?: string;
  gatt?: BluetoothRemoteGATTServer;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

interface HIDCollectionInfo {
  usagePage: number;
  usage: number;
}

interface HIDInputReportEvent extends Event {
  readonly device: HIDDevice;
  readonly reportId: number;
  readonly data: DataView;
}

interface HIDDevice {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly collections: HIDCollectionInfo[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: HIDInputReportEvent) => void): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: 'inputreport', listener: (ev: HIDInputReportEvent) => void): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

interface HID {
  requestDevice(options: {
    filters: Array<{
      vendorId?: number;
      productId?: number;
      usagePage?: number;
      usage?: number;
    }>;
  }): Promise<HIDDevice[]>;
  getDevices(): Promise<HIDDevice[]>;
  addEventListener(type: 'disconnect' | 'connect', listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: 'disconnect' | 'connect', listener: EventListenerOrEventListenerObject): void;
}

interface Navigator {
  bluetooth: {
    requestDevice(options: {
      filters?: Array<{ services?: string[]; name?: string; namePrefix?: string }>;
      optionalServices?: string[];
    }): Promise<BluetoothDevice>;
  };
  hid?: HID;
}
