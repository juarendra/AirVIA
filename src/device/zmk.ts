import { encodeZmkFrame, ZmkFrameDecoder } from '../core/zmk-framing';
import {
  encodeZmkRequest,
  decodeZmkResponse,
  ZmkLockState,
  ZmkErrorCondition,
  type ZmkStudioRequest,
  type ZmkStudioRequestResponse,
  type ZmkStudioNotification,
  type ZmkDeviceInfo,
  type ZmkBehaviorDetails,
  type ZmkKeymap,
  type ZmkPhysicalLayouts,
  type ZmkBehaviorBinding,
  type ZmkLayer,
} from '../core/zmk-protobuf';
import type { ZmkRawTransport } from '../ble/zmk-gatt';

export class ZmkRpcError extends Error {
  constructor(
    message: string,
    public readonly condition?: ZmkErrorCondition,
  ) {
    super(message);
    this.name = 'ZmkRpcError';
  }
}

export class ZmkStudioClient {
  #decoder = new ZmkFrameDecoder();
  #nextRequestId = 1;
  #pending = new Map<
    number,
    {
      resolve: (resp: ZmkStudioRequestResponse) => void;
      reject: (err: Error) => void;
      timeoutId: ReturnType<typeof setTimeout>;
    }
  >();
  #mutex: Promise<void> = Promise.resolve();

  onNotification: ((notif: ZmkStudioNotification) => void) | null = null;
  onDisconnect: (() => void) | null = null;

  constructor(public readonly transport: ZmkRawTransport) {
    transport.onChunk = (chunk) => this.#onChunk(chunk);
    transport.onDisconnect = () => {
      this.#rejectAll(new Error('ZMK Studio disconnected'));
      this.onDisconnect?.();
    };
  }

  #onChunk(chunk: Uint8Array): void {
    for (const rawFrame of this.#decoder.push(chunk)) {
      try {
        const resp = decodeZmkResponse(rawFrame);
        if (resp.notification) {
          this.onNotification?.(resp.notification);
        }
        if (resp.requestResponse) {
          const rr = resp.requestResponse;
          const entry = this.#pending.get(rr.requestId);
          if (entry) {
            clearTimeout(entry.timeoutId);
            this.#pending.delete(rr.requestId);
            if (rr.meta?.noResponse) {
              entry.reject(new ZmkRpcError('No RPC response from ZMK device'));
            } else if (rr.meta?.simpleError !== undefined) {
              const label =
                rr.meta.simpleError === ZmkErrorCondition.UnlockRequired
                  ? 'Keyboard is locked — trigger Studio Unlock on the keyboard first'
                  : `ZMK Studio RPC error (${rr.meta.simpleError})`;
              entry.reject(new ZmkRpcError(label, rr.meta.simpleError));
            } else {
              entry.resolve(rr);
            }
          }
        }
      } catch {
        // Ignore malformed frame and continue resynchronizing
      }
    }
  }

  #rejectAll(err: Error): void {
    for (const [id, entry] of this.#pending) {
      clearTimeout(entry.timeoutId);
      entry.reject(err);
      this.#pending.delete(id);
    }
  }

  async call(req: Omit<ZmkStudioRequest, 'requestId'>, timeoutMs = 4000): Promise<ZmkStudioRequestResponse> {
    const run = async (): Promise<ZmkStudioRequestResponse> => {
      const requestId = this.#nextRequestId++;
      const payload = encodeZmkRequest({ ...req, requestId });
      const framed = encodeZmkFrame(payload);

      const responsePromise = new Promise<ZmkStudioRequestResponse>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          this.#pending.delete(requestId);
          reject(new Error(`ZMK Studio RPC timed out (request #${requestId})`));
        }, timeoutMs);
        this.#pending.set(requestId, { resolve, reject, timeoutId });
      });

      try {
        await this.transport.write(framed);
      } catch (err) {
        const entry = this.#pending.get(requestId);
        if (entry) {
          clearTimeout(entry.timeoutId);
          this.#pending.delete(requestId);
        }
        throw err instanceof Error ? err : new Error('ZMK transport write failed');
      }

      return responsePromise;
    };

    const prev = this.#mutex;
    let release!: () => void;
    this.#mutex = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await run();
    } finally {
      release();
    }
  }

  async getDeviceInfo(): Promise<ZmkDeviceInfo> {
    const res = await this.call({ core: { getDeviceInfo: true } });
    if (!res.core?.getDeviceInfo) throw new ZmkRpcError('Missing device info response');
    return res.core.getDeviceInfo;
  }

  async getLockState(): Promise<ZmkLockState> {
    const res = await this.call({ core: { getLockState: true } });
    return res.core?.getLockState ?? ZmkLockState.Locked;
  }

  async lock(): Promise<void> {
    await this.call({ core: { lock: true } });
  }

  async resetSettings(): Promise<boolean> {
    const res = await this.call({ core: { resetSettings: true } });
    return res.core?.resetSettings ?? true;
  }

  async listAllBehaviors(): Promise<number[]> {
    const res = await this.call({ behaviors: { listAllBehaviors: true } });
    return res.behaviors?.listAllBehaviors ?? [];
  }

  async getBehaviorDetails(behaviorId: number): Promise<ZmkBehaviorDetails> {
    const res = await this.call({ behaviors: { getBehaviorDetails: { behaviorId } } });
    if (!res.behaviors?.getBehaviorDetails) {
      throw new ZmkRpcError(`Missing details for behavior ${behaviorId}`);
    }
    return res.behaviors.getBehaviorDetails;
  }

  async getPhysicalLayouts(): Promise<ZmkPhysicalLayouts> {
    const res = await this.call({ keymap: { getPhysicalLayouts: true } });
    if (!res.keymap?.getPhysicalLayouts) throw new ZmkRpcError('Missing physical layouts response');
    return res.keymap.getPhysicalLayouts;
  }

  async setActivePhysicalLayout(index: number): Promise<ZmkKeymap> {
    const res = await this.call({ keymap: { setActivePhysicalLayout: index } });
    if (!res.keymap?.setActivePhysicalLayout?.ok) {
      throw new ZmkRpcError(`Failed to switch physical layout (err ${res.keymap?.setActivePhysicalLayout?.err ?? 'unknown'})`);
    }
    return res.keymap.setActivePhysicalLayout.ok;
  }

  async getKeymap(): Promise<ZmkKeymap> {
    const res = await this.call({ keymap: { getKeymap: true } });
    if (!res.keymap?.getKeymap) throw new ZmkRpcError('Missing keymap response');
    return res.keymap.getKeymap;
  }

  async setLayerBinding(layerId: number, keyPosition: number, binding: ZmkBehaviorBinding): Promise<void> {
    const res = await this.call({ keymap: { setLayerBinding: { layerId, keyPosition, binding } } });
    const code = res.keymap?.setLayerBinding ?? 0;
    if (code !== 0) {
      throw new ZmkRpcError(`SetLayerBinding rejected (code ${code})`);
    }
  }

  async checkUnsavedChanges(): Promise<boolean> {
    const res = await this.call({ keymap: { checkUnsavedChanges: true } });
    return res.keymap?.checkUnsavedChanges ?? false;
  }

  async saveChanges(): Promise<void> {
    const res = await this.call({ keymap: { saveChanges: true } });
    if (res.keymap?.saveChanges?.err && res.keymap.saveChanges.err !== 0) {
      throw new ZmkRpcError(`Save changes failed (err ${res.keymap.saveChanges.err})`);
    }
  }

  async discardChanges(): Promise<void> {
    await this.call({ keymap: { discardChanges: true } });
  }

  async addLayer(): Promise<{ index: number; layer: ZmkLayer }> {
    const res = await this.call({ keymap: { addLayer: true } });
    if (!res.keymap?.addLayer?.ok) {
      throw new ZmkRpcError(`Add layer failed (err ${res.keymap?.addLayer?.err ?? 'unknown'})`);
    }
    return res.keymap.addLayer.ok;
  }

  async removeLayer(layerIndex: number): Promise<void> {
    const res = await this.call({ keymap: { removeLayer: { layerIndex } } });
    if (!res.keymap?.removeLayer?.ok) {
      throw new ZmkRpcError(`Remove layer failed (err ${res.keymap?.removeLayer?.err ?? 'unknown'})`);
    }
  }

  async moveLayer(startIndex: number, destIndex: number): Promise<ZmkKeymap> {
    const res = await this.call({ keymap: { moveLayer: { startIndex, destIndex } } });
    if (!res.keymap?.moveLayer?.ok) {
      throw new ZmkRpcError(`Move layer failed (err ${res.keymap?.moveLayer?.err ?? 'unknown'})`);
    }
    return res.keymap.moveLayer.ok;
  }

  async setLayerProps(layerId: number, name: string): Promise<void> {
    const res = await this.call({ keymap: { setLayerProps: { layerId, name } } });
    const code = res.keymap?.setLayerProps ?? 0;
    if (code !== 0) throw new ZmkRpcError(`Rename layer failed (code ${code})`);
  }

  async disconnect(): Promise<void> {
    this.#rejectAll(new Error('Disconnected'));
    await this.transport.disconnect();
  }
}
