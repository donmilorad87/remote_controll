# RemoteControl

Control a desktop PC from your phone over the local network, with no server or cloud relay. A small native desktop agent (C, one per OS) listens for UDP packets and announces itself on the LAN; a Flutter mobile app discovers it and sends mouse, keyboard and volume events using a compact binary protocol.

## Features

- **Automatic LAN discovery**: the desktop broadcasts an announce packet every 2 s, and the app lists the desktops it finds
- **Touchpad**: relative cursor movement from touch drags
- **D-pad**: discrete cursor movement with speed control
- **Mouse buttons**: left / middle / right click and scroll
- **Keyboard input**: key press / release with modifiers
- **Volume controls**: up / down / mute
- **Native desktop agents**:
  - Linux: X11 + XTest input, PulseAudio volume, GTK tray icon
  - Windows: Win32 input, Core Audio (IAudioEndpointVolume) volume, system tray icon (cross-compiled with MinGW)
  - macOS: CGEvent input, CoreAudio volume, Cocoa
- Built with `-Wall -Wextra -Werror`, following NASA "Power of 10" style rules (bounded loops, no recursion, assertions)

## Tech stack

- **Desktop**: C11 (Objective-C for the macOS entry point), Make
- **Mobile**: Flutter / Dart, `provider` for state management
- **Transport**: UDP on the LAN

| Port | Purpose |
|------|---------|
| 7482 | Control events (desktop listens) |
| 7483 | Announce / discovery broadcasts |

## Getting started

Phone and PC must be on the same Wi-Fi / LAN, and the firewall must allow UDP 7482–7483.

### Desktop: Linux

Requires `gcc`, `pkg-config`, and the dev packages for GTK 3, libpulse, X11 and XTest
(for example on Debian/Ubuntu: `libgtk-3-dev libpulse-dev libx11-dev libxtst-dev`).

```bash
cd desktop/linux
make
./remotecontrol-desktop
```

### Desktop: Windows (cross-compiled from Linux)

```bash
cd desktop/windows
make -f Makefile.mingw32           # builds remotecontrol-desktop.exe (32-bit)
make -f Makefile.mingw32 package   # copies it into dist/
```

Requires the `i686-w64-mingw32-gcc` toolchain.

### Desktop: macOS

```bash
cd desktop/mac
make
./remotecontrol-desktop
```

Grant the binary Accessibility permission (System Settings → Privacy & Security) so it can control input.

### Mobile app

```bash
cd mobile
flutter pub get
flutter run                     # run on a connected device
flutter build apk --release     # build an Android APK
```

Open the app, wait for your desktop to appear under **Available Desktops**, and tap it to connect.

## Binary protocol

Each UDP packet is `[1 byte event type][payload]`. Defined in `desktop/shared/rc_protocol.h` and `mobile/lib/services/protocol.dart`.

| Event | Type | Payload |
|-------|------|---------|
| Cursor move (D-pad) | `0x01` | direction, speed |
| Mouse click | `0x02` | button |
| Mouse scroll | `0x03` | direction |
| Key press / release | `0x04` / `0x05` | keycode (2 bytes), modifiers |
| Volume | `0x06` | action (down / up / mute) |
| Touchpad | `0x07` | dx, dy (int16) |
| Announce / Connect / Connected | `0xA0` / `0xA1` / `0xA2` | name, port |
| Heartbeat | `0xFF` | none |

## Project structure

```
desktop/
├── shared/    # Protocol and shared desktop types (headers)
├── linux/     # X11/XTest + PulseAudio + GTK tray
├── windows/   # Win32 + tray, MinGW makefile
└── mac/       # CGEvent + CoreAudio + Cocoa
mobile/
└── lib/
    ├── screens/    # Discovery and control screens
    ├── services/   # UDP connection + protocol encoding
    ├── providers/  # App state (provider)
    └── widgets/    # Touchpad, D-pad, mouse buttons, keyboard, volume
```

## License

PolyForm Noncommercial 1.0.0. See [LICENSE](LICENSE).
