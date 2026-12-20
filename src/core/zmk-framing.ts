export const ZMK_FRAMING_SOF = 0xab;
export const ZMK_FRAMING_ESC = 0xac;
export const ZMK_FRAMING_EOF = 0xad;

/**
 * Encodes a raw Protobuf message into a ZMK Studio framed packet
 * (`0xAB ...escaped payload... 0xAD`), matching `@zmkfirmware/zmk-studio-ts-client`.
 */
export function encodeZmkFrame(payload: Uint8Array): Uint8Array {
  const out: number[] = [ZMK_FRAMING_SOF];
  for (let i = 0; i < payload.byteLength; i++) {
    const b = payload[i]!;
    if (b === ZMK_FRAMING_SOF || b === ZMK_FRAMING_ESC || b === ZMK_FRAMING_EOF) {
      out.push(ZMK_FRAMING_ESC);
    }
    out.push(b);
  }
  out.push(ZMK_FRAMING_EOF);
  return new Uint8Array(out);
}

const enum DecodeState {
  Idle = 0,
  AwaitingData = 1,
  Escaped = 2,
}

/**
 * Stateful byte-stream decoder for ZMK Studio framed RPC messages.
 * Handles arbitrary chunk fragmentation over BLE GATT or USB Serial.
 */
export class ZmkFrameDecoder {
  #state = DecodeState.Idle;
  #data: number[] = [];

  push(chunk: Uint8Array): Uint8Array[] {
    const frames: Uint8Array[] = [];
    for (let i = 0; i < chunk.byteLength; i++) {
      const b = chunk[i]!;
      switch (this.#state) {
        case DecodeState.Idle:
          if (b === ZMK_FRAMING_SOF) {
            this.#data = [];
            this.#state = DecodeState.AwaitingData;
          }
          break;
        case DecodeState.AwaitingData:
          if (b === ZMK_FRAMING_SOF) {
            // Resync cleanly if a new SoF arrives unexpectedly
            this.#data = [];
            this.#state = DecodeState.AwaitingData;
          } else if (b === ZMK_FRAMING_ESC) {
            this.#state = DecodeState.Escaped;
          } else if (b === ZMK_FRAMING_EOF) {
            frames.push(new Uint8Array(this.#data));
            this.#data = [];
            this.#state = DecodeState.Idle;
          } else {
            this.#data.push(b);
          }
          break;
        case DecodeState.Escaped:
          this.#data.push(b);
          this.#state = DecodeState.AwaitingData;
          break;
      }
    }
    return frames;
  }

  reset(): void {
    this.#state = DecodeState.Idle;
    this.#data = [];
  }
}
