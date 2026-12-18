# RemoteControl

Control a desktop PC from your phone over the local network, with no server or cloud relay. A small native desktop agent (C, one per OS) listens for UDP packets and announces itself on the LAN; a Flutter mobile app discovers it and sends mouse, keyboard and volume events using a compact binary protocol.

## Download

Always the latest release:

| Platform | File |
|----------|------|
| Windows 10/11 (x64) | [RemoteControl-windows-x64.zip](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-windows-x64.zip) |
| macOS 12+ (Apple Silicon + Intel) | [RemoteControl-macos.dmg](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-macos.dmg) |
| Linux x64 | [RemoteControl-linux-x64.tar.gz](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-linux-x64.tar.gz) · [.deb](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-linux-x64.deb) |
| Android | [RemoteControl-android.apk](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-android.apk) |
| iPhone (sideload) | [RemoteControl-ios-unsigned.ipa](https://github.com/donmilorad87/remote_controll/releases/latest/download/RemoteControl-ios-unsigned.ipa) |

Checksums: `SHA256SUMS.txt` on the [releases page](https://github.com/donmilorad87/remote_controll/releases).
What changed: [CHANGELOG.md](CHANGELOG.md).

Phone and computer must be on the same network, and the computer must allow UDP ports **7482** (events) and **7483**
(discovery) through its firewall.

## Features

- **Automatic LAN discovery**: the desktop broadcasts an announce packet every 2 s, and the app lists the desktops it finds
- **Touchpad**: relative cursor movement from touch drags
- **D-pad**: discrete cursor movement with speed control
- **Mouse buttons**: left / middle / right click and scroll
- **Keyboard input**: key press / release with modifiers
- **Volume controls**: up / down / mute
- **Native desktop agents**:
  - Linux: X11 + XTest input, PulseAudio volume, GTK tray icon
  - Windows: Win32 input, Core Audio (IAudioEndpointVolume) volume, system tray icon (cross-compiled with MinGW-w64, x64)
  - macOS: CGEvent input, CoreAudio volume, Cocoa menu bar
- Built with `-Wall -Wextra -Werror`, following NASA "Power of 10" style rules (bounded loops, no recursion, assertions)

## Install

**Windows.** Unzip and run `RemoteControl.exe`; it sits in the system tray. The app is not code-signed, so
SmartScreen may say "Windows protected your PC": click **More info → Run anyway**. Allow it on private networks when
the firewall asks.

**macOS.** Open the .dmg and drag RemoteControl to Applications. It is not notarised, so the first time
**right-click the app → Open → Open** (or run `xattr -dr com.apple.quarantine /Applications/RemoteControl.app`).
It lives in the menu bar. To move the mouse and type it needs **System Settings → Privacy & Security →
Accessibility** turned on for RemoteControl.

**Linux (X11).** Needs GTK 3, libXtst and PulseAudio (or PipeWire's Pulse layer):
`sudo apt install libgtk-3-0 libxtst6 libpulse0`. Then either `sudo apt install ./RemoteControl-linux-x64.deb` and
run `remotecontrol-desktop`, or unpack the .tar.gz and run `RemoteControl/remotecontrol-desktop`. Wayland sessions
need XWayland, and input injection only reaches X11 apps.

**Android.** Download the .apk on the phone and open it. Android asks to allow **Install unknown apps** for your
browser or file manager: allow it, then install. The APK is signed with the project's release key, so later
versions install as updates.

**iPhone.** There is no App Store / TestFlight build yet. The .ipa is unsigned: install it with
[AltStore](https://altstore.io) or [Sideloadly](https://sideloadly.io), which sign it with your own Apple ID
(free Apple IDs must refresh it every 7 days).

## Tech stack

- **Desktop**: C11 (Objective-C for the macOS entry point), Make
- **Mobile**: Flutter / Dart, `provider` for state management
- **Transport**: UDP on the LAN

| Port | Purpose |
|------|---------|
| 7482 | Control events (desktop listens) |
| 7483 | Announce / discovery broadcasts |

## Build from source

| Target | Command |
|--------|---------|
| Linux | `sudo apt install libx11-dev libxtst-dev libgtk-3-dev libpulse-dev && make -C desktop/linux` |
| Windows (cross-compile on Linux) | `sudo apt install gcc-mingw-w64-x86-64 && make -C desktop/windows -f Makefile.mingw32` |
| macOS | `make -C desktop/mac` (Xcode command line tools) |
| Android / iOS | `cd mobile && flutter build apk --release` / `flutter build ios --release --no-codesign` (Flutter 3.50) |

`make … VERSION=1.2.3` stamps the version into the desktop apps (`--version`). Android release signing reads
`mobile/android/key.properties` (gitignored); without it the release build is signed with the debug key.

Mobile: open the app, wait for your desktop to appear under **Available Desktops**, and tap it to connect.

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
├── shared/    # Protocol, session rules and shared desktop types (headers)
├── linux/     # X11/XTest + PulseAudio + GTK tray
├── windows/   # Win32 + tray, MinGW makefile
└── mac/       # CGEvent + CoreAudio + Cocoa
mobile/
└── lib/
    ├── screens/    # Discovery and control screens
    ├── services/   # UDP connection + protocol encoding
    ├── providers/  # App state (provider)
    └── widgets/    # Touchpad, D-pad, mouse buttons, keyboard, volume
tests/         # C unit tests (tests/c), CI script tests (tests/ci), groups.json
scripts/       # test-groups.mjs, CI helpers (pick-groups, release)
```

## Tests

Tests are grouped in [tests/groups.json](tests/groups.json): `protocol`, `session`, `mobile`, `ci`.

```bash
node scripts/test-groups.mjs --list         # groups and file counts
node scripts/test-groups.mjs all            # everything (C, Flutter, CI scripts)
node scripts/test-groups.mjs protocol --kind=c
make -C tests/c                             # C unit tests directly (-Werror, ASan/UBSan)
cd mobile && flutter analyze && flutter test
```

## CI/CD and releases

[.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) runs on every push and pull request to master:
plan → tests (C, CI scripts, `flutter analyze`, `flutter test`) → builds for Windows, macOS, Linux, Android and
iOS. Every run uploads the five files as workflow artifacts.

**Every push to master that passes is released automatically** as a new GitHub Release with the five files plus
the .deb and `SHA256SUMS.txt`. Release rules (`scripts/ci/release.mjs`):

- The version is the highest `vX.Y.Z` tag plus one patch (`1.0.3` → `1.0.4`). With no tag yet it is the version in
  `mobile/pubspec.yaml`; a pubspec version higher than the bump also wins.
- Put `[release: minor]` or `[release: major]` in the commit message to bump those, or `[no-release]` to build
  without releasing.
- The version is passed to the builds (`--build-name`, `VERSION=`); nothing is committed back. The release job
  creates the tag itself, and since that tag is made with the workflow token it does not start another run.
  Pushing a tag by hand does not release anything: releases come only from master.
- Runs on master are queued one at a time, so two quick pushes cannot claim the same version.
- Release notes are the commit subjects since the previous tag, as plain text; CHANGELOG.md is the curated history.
- Pull requests and manual runs build and test only.

Run only some tests: `[test: protocol,session]` in the commit message or PR title, or the `test_groups` input of a
manual run.

Android signing uses the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The keystore backup is kept outside git; losing it means
existing installs cannot be updated, only reinstalled.

### Adding iOS signing and TestFlight later

When there is an Apple Developer account:

1. Add secrets: the distribution certificate (.p12, base64) and its password, the provisioning profile (base64),
   and an App Store Connect API key (key id, issuer id, .p8 contents).
2. In the `build-ios` job, import the certificate and profile into a temporary keychain, replace
   `flutter build ios --no-codesign` with `flutter build ipa --release --export-options-plist=…`, and upload the
   result with `xcrun altool --upload-app` (or `fastlane pilot`) using the API key.
3. Rename the asset if the signed IPA should replace the unsigned one (the download page links to
   `RemoteControl-ios-unsigned.ipa`).

## License

PolyForm Noncommercial 1.0.0. See [LICENSE](LICENSE).
