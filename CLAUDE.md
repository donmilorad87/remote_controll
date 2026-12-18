# RemoteControl

Direct LAN remote control. A mobile phone controls a desktop PC over the local network — no server needed.

## Architecture

```
┌──────────────┐      UDP (direct LAN)      ┌──────────────────┐
│  Flutter App  │ ◄────────────────────────► │  Desktop App      │
│  (Android/iOS)│                             │  (Win/Lin/Mac)    │
│  Enter code   │    Same WiFi / LAN         │  Shows 6-digit    │
│  or scan QR   │                             │  code + QR        │
└──────────────┘                             └──────────────────┘
```

## Connection Flow (auto-discovery, no pairing code)

1. Desktop listens for events on UDP `7482` and broadcasts ANNOUNCE (name + port) to `7483` every 2 s
2. Mobile listens on `7483`, lists the desktops it hears, and the user taps one
3. Mobile sends CONNECT; desktop adds it to a session slot (max 8) and replies CONNECTED + ANNOUNCE
4. Mobile sends control events + HEARTBEAT; desktop ignores events from unknown senders
5. A mobile with no traffic for 30 s is dropped

## Project Structure

```
remote/
├── desktop/
│   ├── shared/           # Cross-platform headers
│   │   ├── rc_protocol.h # Binary event protocol
│   │   ├── rc_session.h  # Connected-mobile slot table (pure, unit-tested)
│   │   ├── rc_desktop.h  # Desktop server types
│   ├── linux/            # Linux: X11/XTest + PulseAudio + GTK
│   ├── windows/          # Windows: Win32 + WASAPI
│   └── mac/              # macOS: CGEvent + CoreAudio + Cocoa
├── mobile/               # Flutter app (Android + iOS + Linux)
├── tests/                # C unit tests, CI script tests, groups.json
└── scripts/              # test-groups, CI helpers
```

## Ports

| Port | Purpose |
|------|---------|
| 7482 | UDP events (desktop listens) |
| 7483 | UDP announce broadcast (mobile listens) |

## Binary Protocol

```
[1 byte: event_type] [variable: payload]
```

| Event | Type | Payload |
|-------|------|---------|
| Cursor Move | 0x01 | direction(1) + speed(1) |
| Mouse Click | 0x02 | button(1) |
| Mouse Scroll | 0x03 | direction(1) |
| Key Press | 0x04 | keycode(2, BE) + modifiers(1) |
| Key Release | 0x05 | keycode(2, BE) + modifiers(1) |
| Volume | 0x06 | action(1) |
| Touchpad | 0x07 | dx(2, BE signed) + dy(2, BE signed) |
| Announce | 0xA0 | name_len(1) + name(≤32) + port(2, BE) |
| Connect | 0xA1 | (none) |
| Connected | 0xA2 | (none) |
| Heartbeat | 0xFF | (none) |

## Coding Standards

- C code follows NASA "Power of 10" rules
- Functions ≤ 60 lines, ≥ 2 assertions per function
- No recursion, no goto, bounded loops
- Compile with `-Wall -Wextra -Werror`

## Releases and changelog

- Every push to master that passes CI becomes a GitHub Release (patch bump; `[release: minor|major]`,
  `[no-release]` in the commit message). See README "CI/CD and releases".
- Every behaviour change adds a line under `## [Unreleased]` in CHANGELOG.md in the same commit; when CI
  publishes vX.Y.Z, fold `[Unreleased]` into `[X.Y.Z]` (changelog skill).
- Tests: `node scripts/test-groups.mjs all`; a new test file must be added to tests/groups.json.
