# AirVIA v2 — Universal Keyboard Configurator

Local-first browser configurator unifying **VIA (v9–v13)**, **Vial (v1–v6)**, **ZMK Studio (BLE & USB Serial)**, **AirVIA BLE VIA v13**, and **OrthoPad CAD** — all in a single dark control surface with zero backend, accounts, or telemetry.

## Supported Ecosystems & Features

| Ecosystem | Transport | Highlights |
|---|---|---|
| **VIA (v9–v13)** | USB WebHID (`0xFF60/0x61`) & BLE GATT (`0xFF60/0x61`) | Official VIA V2/V3 KLE JSON parser, dynamic Layout Options, full QMK Keycodes (`MT`, `LT`, `Mod+Key`, `ANY`), Visual Macro Builder + Live Recorder, QMK RGB/Backlight/RGB Matrix + V3 Custom Menus, Key & Switch Matrix Tester, diff-based Profiles |
| **Vial (v1–v6)** | USB WebHID (`0xFF60/0x61` + `0xFE`) | Self-describing XZ-compressed definition download (no JSON needed), Security Unlock flow, Tap Dance, Combos, Key Overrides, Alt Repeat Keys, live QMK Settings (Magic, Grave Escape, Tap-Hold, Auto Shift, Combo, One-Shot, Mouse Keys), VialRGB, Vial v5 extended Macros, `.vil` export/import |
| **ZMK Studio** | Web Bluetooth GATT (`00000000-0196-6107-c967-c5cfb1c2482a`) & USB Web Serial | Native Proto3 RPC (`0xAB/0xAC/0xAD` framing), real-time Studio Lock/Unlock notifications, Physical Layout switching, dynamic Behavior introspection (`&kp`, `&mt`, `&lt`, `&mo`, `&bt`, `&out`, etc.), Layer CRUD (Add/Remove/Move/Rename), explicit Save/Discard to flash |
| **OrthoPad CAD** | USB Web Serial (115200 baud, CRC-16) | Custom ATmega32U4 firmware (`firmware/`), 3-layer CAD keymap, encoder, 50 Hz Live Joystick Monitor, Calibration Wizard (median center, p95 noise, auto deadzone), HID suppression Test Mode, dual-slot EEPROM commit |

Interactive built-in **Demo Vial65** and **Demo ZMK Corne** simulators are available directly in the sidebar/onboarding so every workflow can be tested without hardware.

## OrthoPad CAD configurator

AirVIA juga menyediakan konfigurator USB untuk OrthoPad berbasis Arduino Pro Micro / ATmega32U4. Buka tab **OrthoPad**, hubungkan lewat Web Serial, lalu atur keymap tiga layer, encoder, joystick CAD settings, pantau posisi raw joystick secara live, dan simpan konfigurasi ke EEPROM firmware tanpa reflash.

Firmware ada di `firmware/` dan dibangun dengan PlatformIO:

```sh
cd firmware
pio run -e promicro5v
pio run -e diagnostic
```

Konfigurasi OrthoPad memakai protokol biner khusus, bukan VIA v13. Detail frame dan command ada di `firmware/protocol.md`.
Panduan penggunaan lengkap ada di [`docs/OrthoPad-Usage.md`](docs/OrthoPad-Usage.md).

## Try It

**[Launch AirVIA →](https://juarendra.github.io/AirVIA/)**

> Needs Chrome or Edge. Web Bluetooth API not supported in Firefox/Safari.

## Usage

1. Open the [live app](https://juarendra.github.io/AirVIA/) or serve locally.
2. Load a V3 JSON definition file for your keyboard.
3. Click **Connect** and pair with your BLE keyboard.
4. Wait for synchronization to complete.
5. Edit your keymap, encoders, or lighting (if supported).

## Manual Pengguna

A complete 17-section user manual in **Indonesian** is embedded in the app under the "Help" group (desktop sidebar) or "Manual Pengguna" tab (mobile bottom bar). The rest of the UI remains in **English**.

The manual is searchable (title, summary, keywords, and body text) and includes a table of contents with section links. It covers quick start, browser setup, definition files, connection, sync status, keymap, encoder, lighting, layout, macros, profiles, save/apply/verify, disconnect recovery, BLE troubleshooting, definition/profile errors, privacy, and RC limitations.

**Manual, definition loading, and profile management work offline and without Web Bluetooth** — only BLE connection features require a supported browser.

## Privacy and Security

AirVIA is **local-first**. It runs entirely in your browser without a backend.
- Profiles and backups are saved to your local machine.
- No analytics, telemetry, or cloud tracking are used.
- Web Bluetooth requests direct, local pairing only to the VIA service UUID.

## Hardware Support

v1.0.0-rc.1 is protocol-verified via deterministic VIA v13 simulator. Hardware testing pending.

Initial public support is bounded. Features like Encoders, Lighting, Layouts, and Macros will gracefully disable if your specific firmware version does not expose them.

## Development

```sh
pnpm install
pnpm dev          # Vite dev server with HMR
pnpm test         # Vitest unit tests
pnpm build        # Production build to dist/
```

## Architecture

| Layer | Path | Role |
|-------|------|------|
| **core** | `src/core/` | Protocol encoding, V3 JSON parsing, keycode tables |
| **ble** | `src/ble/` | BLE transport, command queue |
| **serial** | `src/serial/` | Web Serial transport untuk OrthoPad |
| **device** | `src/device/` | Backend dan codec konfigurasi OrthoPad |
| **store** | `src/store/` | Svelte 5 reactive state |
| **ui** | `src/ui/` | Svelte 5 components |
| **firmware** | `firmware/` | PlatformIO firmware Pro Micro dan protokol USB |

## Browser Support

Web Bluetooth untuk koneksi BLE, sinkronisasi, dan write VIA memerlukan:

- Chrome 122+
- Edge 122+

Web Serial untuk OrthoPad juga memerlukan Chrome atau Edge dengan izin serial pada origin aplikasi. Firefox dan Safari tidak mendukung API browser tersebut.

Manual, definition loader, profile manager, dan editor offline tetap dapat dipakai tanpa Web Bluetooth/Web Serial.

## License

MIT
