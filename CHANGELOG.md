# Changelog

All notable changes to RemoteControl. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
versions: [SemVer](https://semver.org/). Newest first.

Every push to master that passes CI is released automatically (see README, "Releases"). The GitHub Release notes
list the commit subjects; this file is the curated version.

## [Unreleased]

## [1.0.0] - 2026-12-18
### Added
- Downloadable builds for every platform on each release: Windows x64 (.zip), macOS 12+ universal (.dmg), Linux x64
  (.tar.gz and .deb), Android (signed .apk) and iPhone (unsigned .ipa for AltStore/Sideloadly), with SHA256 checksums.
- The desktop apps show their version in the tray/menu bar and answer `--version`.
- The phone app and the desktop apps carry the release version.
### Changed
- Licensed under PolyForm Noncommercial 1.0.0.
- The app is called "RemoteControl" on the phone's home screen.
- The Windows app is now 64-bit.
- The Android app builds with the current Flutter toolchain (Gradle 9, Android Gradle Plugin 9).
### Fixed
- The macOS app builds again and asks for the Accessibility permission it needs to move the mouse and type.
- The Linux desktop app initialises GTK before creating its tray icon.
- A desktop name longer than 255 characters is shortened correctly in the LAN announcement instead of being cut to
  a few characters.
- Malformed packets with no data are rejected instead of being read.

## Before 1.0.0 - 2026-03-19 (untagged)
### Added
- First version: a phone (Flutter, Android and iOS) finds desktops on the same Wi-Fi automatically and controls the
  cursor, mouse buttons, scrolling, keyboard and volume over UDP. Desktop apps for Linux (X11 + PulseAudio + GTK tray),
  Windows (Win32 + WASAPI) and macOS (CGEvent + CoreAudio, menu bar).

[Unreleased]: https://github.com/donmilorad87/remote_controll/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/donmilorad87/remote_controll/releases/tag/v1.0.0
