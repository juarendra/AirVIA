# Changelog

## [2.0.0] - 2026-12-20
### Added
- **Universal WebHID Transport (`src/hid/transport.ts`)**: Direct USB Raw HID (`0xFF60/0x61`) support for commercial VIA (v9–v13) and Vial (v1–v6) keyboards with automatic Vial detection.
- **Official VIA V2/V3 & Vial KLE Parser (`src/core/kle-parser.ts`)**: Full Keyboard Layout Editor parser with dynamic MSB-to-LSB layout options morphing, encoder detection, `customKeycodes`, and V3 `menus` custom UI rendering.
- **Full QMK Keycode Engine & `ANY` Expression Parser (`src/core/keycodes.ts`, `KeycodePicker.svelte`)**: Interactive builders for Mod-Tap (`MT`), Layer-Tap (`LT`), Mod+Key combos, One-Shot Modifiers, Mouse Keys, Lighting/Audio, Quantum (`CW_TOGG`, `QK_LLCK`, `QK_REP`, `QK_AREP`), Tap Dance `TD(0..31)`, dynamic definition `customKeycodes`, and raw `ANY` QMK/hex expressions.
- **Visual Macro Builder & Live Recorder (`src/core/macros.ts`, `MacroEditor.svelte`)**: Full VIA v2 & Vial v5 macro encoding (text, 1-byte & 2-byte extended tap/down/up, VIA & Vial delays), step reordering, live keystroke capture, and raw hex inspector.
- **Complete Vial v6 Stack (`src/core/vial-protocol.ts`, `src/device/vial.ts`, `src/ui/vial/`)**: Self-describing XZ-decompressed definitions (`xz-decompress`), Security Unlock modal, Tap Dance, Combos, Key Overrides, Alt Repeat Key, live QMK Settings (`qmk_settings.json`), VialRGB, `.vil` export/import, and `VialSimulatorTransport` (Demo Vial65).
- **Complete ZMK Studio Stack (`src/core/zmk-framing.ts`, `src/core/zmk-protobuf.ts`, `src/ble/zmk-gatt.ts`, `src/serial/zmk-serial.ts`, `src/device/zmk.ts`, `src/ui/zmk/`)**: Zero-dependency Proto3 RPC over framed BLE GATT & USB Serial, real-time Studio Lock/Unlock notifications, Physical Layout switcher, dynamic Behavior introspection picker, Layer CRUD (Add/Remove/Move/Rename), explicit Save/Discard, and `ZmkSimulatorTransport` (Demo ZMK Corne).
- **Key & Hardware Switch Matrix Tester (`src/ui/tester/MatrixTester.svelte`)**: OS key event tester + live hardware switch matrix polling (`id_switch_matrix_state`).
- **Fixed VIA Lighting Channels (`src/ui/lighting/LightingPanel.svelte`)**: Corrected QMK V3 lighting channel routing (Backlight/RGBLight/RGB Matrix/AirVIA legacy) and added VIA V3 Custom Menus support.

## Unreleased
### Added
- OrthoPad Web Serial configurator in `src/App.svelte`, `src/serial/transport.ts`, `src/device/orthopad.ts`, `src/store/orthopad.svelte.ts`, and `src/ui/orthopad/OrthoPadWorkspace.svelte`.
- PlatformIO Pro Micro firmware, EEPROM persistence, CAD input handling, HID output, and protocol documentation in `firmware/`.
- OrthoPad protocol and backend regression tests in `src/core/orthopad-protocol.test.ts` and `src/device/orthopad.test.ts`.
- Encoder tester telemetry and firmware logical joystick axis swap.
- Joystick monitor polling raised to 20 Hz with client-side position interpolation.
- Legacy 8-byte telemetry compatibility so joystick monitor remains usable before firmware `0.3.0`.
- Invert X/Y is now reflected by the effective-position dot while raw ADC remains visible.
- Encoder detent accumulator reset prevents repeated wheel reports after rotation stops; native regression coverage is in `firmware/test/test_encoder_logic/`.
- Joystick monitor test mode suppresses HID side effects while testing encoder and switches.
- Pro Micro USB product descriptor now reports `OrthoPad`.
- Joystick HID polling corrected to 20 Hz; normal mode moves the OS cursor while monitor test mode suppresses HID.
- Joystick Y inversion default changed to normal orientation after hardware validation.
- Fusion CAD gestures now support encoder-switch middle-button drag and joystick-switch modifier chords.
- Fusion orbit chord presses the modifier before middle-button drag to avoid starting as pan.
- Joystick switch now starts Fusion orbit directly; encoder switch starts pan during joystick movement.
- Joystick default tuning lowered to `Speed=150`, `Curve=700`, `Deadzone=30` for slower and smoother Fusion control.
- Joystick speed/curve defaults reduced again to `Speed=50`, `Curve=500` after Fusion validation.
- Joystick polling raised to 50 Hz and speed reduced to `8` for finer Fusion movement steps.
- AirVIA monitor now polls at 50 Hz and displays recommended joystick tuning in CAD settings.
- Joystick Calibration Wizard estimates center, noise, range, deadzone, and invert flags without emitting HID.
### Verification
- `svelte-check`, `tsc --noEmit`, and Vitest: 24 files, 205 tests passed.
- Firmware encoder regression logic check passed; native test execution requires a local GCC toolchain.
### Impact and rollback
- Adds a separate OrthoPad USB flow; existing BLE/VIA flow remains available.
- Roll back by reverting the Unreleased changes and removing the OrthoPad files listed above.

## [1.0.0] - 2026-08-04
### Added
- Complete rewrite of BLE transmission utilizing strict queued command matching.
- Protocol compatibility validation guard for VIA v13.
- Dark Control Surface UI.
- Local Profile JSON Export/Import.
- Safe profile application diffing.