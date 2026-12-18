/* Unit tests: desktop/shared/rc_protocol.h encode/decode. */
#include "rc_test.h"
#include "rc_protocol.h"

static void test_cursor_roundtrip(void)
{
    uint8_t b[8]; rc_event_t e;
    RC_CHECK(rc_ser_cursor(RC_DIR_LEFT, 7, b, sizeof(b)) == 3);
    RC_CHECK(rc_event_deserialize(b, 3, &e) == 0);
    RC_CHECK(e.type == RC_EVT_CURSOR_MOVE);
    RC_CHECK(e.data.cursor_move.direction == RC_DIR_LEFT && e.data.cursor_move.speed == 7);
}

static void test_touchpad_negative_roundtrip(void)
{
    uint8_t b[8]; rc_event_t e;
    RC_CHECK(rc_ser_touchpad(-300, 32767, b, sizeof(b)) == 5);
    RC_CHECK(b[1] == 0xFE && b[2] == 0xD4); /* big-endian, two's complement */
    RC_CHECK(rc_event_deserialize(b, 5, &e) == 0);
    RC_CHECK(e.data.touchpad.dx == -300 && e.data.touchpad.dy == 32767);
}

static void test_click_scroll_volume_roundtrip(void)
{
    uint8_t b[8]; rc_event_t e;
    RC_CHECK(rc_ser_click(RC_MOUSE_RIGHT, b, sizeof(b)) == 2);
    RC_CHECK(rc_event_deserialize(b, 2, &e) == 0 && e.data.mouse_click.button == RC_MOUSE_RIGHT);
    RC_CHECK(rc_ser_scroll(-1, b, sizeof(b)) == 2);
    RC_CHECK(rc_event_deserialize(b, 2, &e) == 0 && e.data.mouse_scroll.direction == -1);
    RC_CHECK(rc_ser_volume(RC_VOL_MUTE, b, sizeof(b)) == 2);
    RC_CHECK(rc_event_deserialize(b, 2, &e) == 0 && e.data.volume.action == RC_VOL_MUTE);
}

static void test_key_roundtrip(void)
{
    uint8_t b[8]; rc_event_t e;
    RC_CHECK(rc_ser_key(RC_EVT_KEY_RELEASE, 0xABCD, 0x05, b, sizeof(b)) == 4);
    RC_CHECK(rc_event_deserialize(b, 4, &e) == 0);
    RC_CHECK(e.type == RC_EVT_KEY_RELEASE);
    RC_CHECK(e.data.key.keycode == 0xABCD && e.data.key.modifiers == 0x05);
}

static void test_announce_roundtrip(void)
{
    uint8_t b[64]; rc_event_t e;
    int n = rc_ser_announce("office-pc", 7482, b, sizeof(b));
    RC_CHECK(n == 1 + 1 + 9 + 2);
    RC_CHECK(rc_event_deserialize(b, (size_t)n, &e) == 0);
    RC_CHECK(strcmp(e.data.announce.name, "office-pc") == 0);
    RC_CHECK(e.data.announce.port == 7482);
}

static void test_announce_long_name_clamped(void)
{
    char name[300]; uint8_t b[64];
    memset(name, 'x', sizeof(name) - 1);
    name[sizeof(name) - 1] = '\0';
    /* 299 chars: must clamp to RC_MAX_NAME_LEN, not wrap modulo 256 */
    RC_CHECK(rc_ser_announce(name, 1, b, sizeof(b)) == 1 + 1 + RC_MAX_NAME_LEN + 2);
    RC_CHECK(b[1] == RC_MAX_NAME_LEN);
    name[260] = '\0'; /* 260 % 256 = 4 */
    RC_CHECK(rc_ser_announce(name, 1, b, sizeof(b)) == 1 + 1 + RC_MAX_NAME_LEN + 2);
    RC_CHECK(b[1] == RC_MAX_NAME_LEN);
    RC_CHECK(rc_ser_announce(NULL, 1, b, sizeof(b)) == -1);
}

static void test_no_payload_events(void)
{
    uint8_t b[2]; rc_event_t e;
    RC_CHECK(rc_ser_connect(b, 1) == 1 && rc_event_deserialize(b, 1, &e) == 0 && e.type == RC_EVT_CONNECT);
    RC_CHECK(rc_ser_connected(b, 1) == 1 && rc_event_deserialize(b, 1, &e) == 0 && e.type == RC_EVT_CONNECTED);
    RC_CHECK(rc_ser_heartbeat(b, 1) == 1 && rc_event_deserialize(b, 1, &e) == 0 && e.type == RC_EVT_HEARTBEAT);
}

static void test_serializers_reject_small_buffers(void)
{
    uint8_t b[8];
    RC_CHECK(rc_ser_cursor(0, 0, b, 2) == -1);
    RC_CHECK(rc_ser_touchpad(0, 0, b, 4) == -1);
    RC_CHECK(rc_ser_click(0, b, 1) == -1);
    RC_CHECK(rc_ser_scroll(0, b, 1) == -1);
    RC_CHECK(rc_ser_key(RC_EVT_KEY_PRESS, 0, 0, b, 3) == -1);
    RC_CHECK(rc_ser_volume(0, b, 1) == -1);
    RC_CHECK(rc_ser_announce("ab", 1, b, 5) == -1);
    RC_CHECK(rc_ser_connect(b, 0) == -1);
}

static void test_deserialize_rejects_truncated(void)
{
    const uint8_t cursor[] = { RC_EVT_CURSOR_MOVE, 1 };
    const uint8_t touch[] = { RC_EVT_TOUCHPAD, 0, 1, 0 };
    const uint8_t key[] = { RC_EVT_KEY_PRESS, 0, 1 };
    const uint8_t click[] = { RC_EVT_MOUSE_CLICK };
    rc_event_t e;
    RC_CHECK(rc_event_deserialize(cursor, sizeof(cursor), &e) == -1);
    RC_CHECK(rc_event_deserialize(touch, sizeof(touch), &e) == -1);
    RC_CHECK(rc_event_deserialize(key, sizeof(key), &e) == -1);
    RC_CHECK(rc_event_deserialize(click, sizeof(click), &e) == -1);
}

static void test_deserialize_rejects_bad_input(void)
{
    const uint8_t unknown[] = { 0x42, 0, 0 };
    const uint8_t ann_too_long[] = { RC_EVT_ANNOUNCE, 33, 'a', 'b' };
    const uint8_t ann_short[] = { RC_EVT_ANNOUNCE, 5, 'a', 'b', 0, 1 };
    rc_event_t e;
    RC_CHECK(rc_event_deserialize(unknown, sizeof(unknown), &e) == -1);
    RC_CHECK(rc_event_deserialize(ann_too_long, sizeof(ann_too_long), &e) == -1);
    RC_CHECK(rc_event_deserialize(ann_short, sizeof(ann_short), &e) == -1);
    RC_CHECK(rc_event_deserialize(unknown, 0, &e) == -1);
    RC_CHECK(rc_event_deserialize(NULL, 3, &e) == -1);
    RC_CHECK(rc_event_deserialize(unknown, 3, NULL) == -1);
}

int main(void)
{
    static const rc_test_case_t cases[] = {
        { "cursor_roundtrip", test_cursor_roundtrip },
        { "touchpad_negative_roundtrip", test_touchpad_negative_roundtrip },
        { "click_scroll_volume_roundtrip", test_click_scroll_volume_roundtrip },
        { "key_roundtrip", test_key_roundtrip },
        { "announce_roundtrip", test_announce_roundtrip },
        { "announce_long_name_clamped", test_announce_long_name_clamped },
        { "no_payload_events", test_no_payload_events },
        { "serializers_reject_small_buffers", test_serializers_reject_small_buffers },
        { "deserialize_rejects_truncated", test_deserialize_rejects_truncated },
        { "deserialize_rejects_bad_input", test_deserialize_rejects_bad_input },
    };
    return rc_run_tests("protocol", cases, (int)(sizeof(cases) / sizeof(cases[0])));
}
