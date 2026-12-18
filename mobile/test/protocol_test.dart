// Byte layouts must match desktop/shared/rc_protocol.h (tests/c/test_protocol.c checks the C side).
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:remotecontrol_mobile/services/protocol.dart';

void main() {
  group('Protocol encode', () {
    test('cursor move', () {
      expect(Protocol.cursorMove(CursorDir.left, 7), [0x01, 2, 7]);
    });

    test('touchpad is big-endian two\'s complement', () {
      expect(Protocol.touchpad(-300, 32767), [0x07, 0xFE, 0xD4, 0x7F, 0xFF]);
    });

    test('click, scroll (negative), volume', () {
      expect(Protocol.mouseClick(MouseButton.right), [0x02, 2]);
      expect(Protocol.mouseScroll(-1), [0x03, 0xFF]);
      expect(Protocol.volume(VolumeAction.mute), [0x06, 2]);
    });

    test('key press / release carry 16-bit keycode + modifiers', () {
      expect(Protocol.keyPress(0xABCD, 0x05), [0x04, 0xAB, 0xCD, 0x05]);
      expect(Protocol.keyRelease(0xFF08, 0), [0x05, 0xFF, 0x08, 0]);
    });

    test('connect and heartbeat are one byte', () {
      expect(Protocol.connectPacket(), [0xA1]);
      expect(Protocol.heartbeat(), [0xFF]);
    });
  });

  group('DesktopInfo.fromAnnounce', () {
    Uint8List announce(String name, int port) => Uint8List.fromList([
          EventType.announce,
          name.length,
          ...name.codeUnits,
          (port >> 8) & 0xFF,
          port & 0xFF,
        ]);

    test('parses name, port and sender ip', () {
      final info = DesktopInfo.fromAnnounce(announce('office-pc', 7482), '192.168.0.5');
      expect(info, isNotNull);
      expect(info!.name, 'office-pc');
      expect(info.port, 7482);
      expect(info.id, '192.168.0.5:7482');
    });

    test('empty name is valid', () {
      expect(DesktopInfo.fromAnnounce(announce('', 1), '10.0.0.1')?.name, '');
    });

    test('rejects other types, empty and truncated packets', () {
      expect(DesktopInfo.fromAnnounce(Uint8List(0), 'x'), isNull);
      expect(DesktopInfo.fromAnnounce(Uint8List.fromList([0x01, 0, 0, 0]), 'x'), isNull);
      expect(DesktopInfo.fromAnnounce(Uint8List.fromList([0xA0, 5, 0x61, 0x62, 0, 1]), 'x'), isNull);
    });
  });
}
