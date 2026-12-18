/* Unit tests: desktop/shared/rc_session.h (connected-mobile slot table). */
#include "rc_test.h"
#include "rc_session.h"

#include <arpa/inet.h>

static struct sockaddr_in addr(const char *ip, uint16_t port)
{
    struct sockaddr_in a;
    memset(&a, 0, sizeof(a));
    a.sin_family = AF_INET;
    a.sin_port = htons(port);
    inet_pton(AF_INET, ip, &a.sin_addr);
    return a;
}

static void test_unknown_sender_is_not_accepted(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    RC_CHECK(rc_session_find(s, RC_MAX_MOBILES, &a) == -1);
    RC_CHECK(!rc_session_touch(s, RC_MAX_MOBILES, &a, 100));
}

static void test_connect_then_events_accepted(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    int idx = rc_session_connect(s, RC_MAX_MOBILES, &a, 100);
    RC_CHECK(idx == 0);
    RC_CHECK(rc_session_touch(s, RC_MAX_MOBILES, &a, 110));
    RC_CHECK(s[0].last_seen == 110);
}

static void test_reconnect_reuses_slot(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &a, 100) == 0);
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &a, 105) == 0);
    RC_CHECK(!s[1].active);
}

static void test_same_ip_other_port_is_another_mobile(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    struct sockaddr_in b = addr("192.168.0.5", 5001);
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &a, 1) == 0);
    RC_CHECK(!rc_session_touch(s, RC_MAX_MOBILES, &b, 2));
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &b, 2) == 1);
}

static void test_full_table_rejects_new_mobile(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    for (int i = 0; i < RC_MAX_MOBILES; i++) {
        struct sockaddr_in a = addr("10.0.0.1", (uint16_t)(6000 + i));
        RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &a, 1) == i);
    }
    struct sockaddr_in extra = addr("10.0.0.2", 6000);
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &extra, 1) == -1);
}

static void test_expire_after_timeout(void)
{
    rc_mobile_slot_t s[RC_MAX_MOBILES] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    RC_CHECK(rc_session_connect(s, RC_MAX_MOBILES, &a, 100) == 0);
    RC_CHECK(rc_session_expire(s, RC_MAX_MOBILES, 100 + RC_SESSION_TIMEOUT_SEC) == 0);
    RC_CHECK(s[0].active);
    RC_CHECK(rc_session_expire(s, RC_MAX_MOBILES, 101 + RC_SESSION_TIMEOUT_SEC) == 1);
    RC_CHECK(!s[0].active && !rc_session_touch(s, RC_MAX_MOBILES, &a, 200));
}

static void test_expired_slot_is_reused(void)
{
    rc_mobile_slot_t s[1] = { 0 };
    struct sockaddr_in a = addr("192.168.0.5", 5000);
    struct sockaddr_in b = addr("192.168.0.6", 5000);
    RC_CHECK(rc_session_connect(s, 1, &a, 0) == 0);
    RC_CHECK(rc_session_connect(s, 1, &b, 1) == -1);
    RC_CHECK(rc_session_expire(s, 1, 100) == 1);
    RC_CHECK(rc_session_connect(s, 1, &b, 100) == 0);
}

int main(void)
{
    static const rc_test_case_t cases[] = {
        { "unknown_sender_is_not_accepted", test_unknown_sender_is_not_accepted },
        { "connect_then_events_accepted", test_connect_then_events_accepted },
        { "reconnect_reuses_slot", test_reconnect_reuses_slot },
        { "same_ip_other_port_is_another_mobile", test_same_ip_other_port_is_another_mobile },
        { "full_table_rejects_new_mobile", test_full_table_rejects_new_mobile },
        { "expire_after_timeout", test_expire_after_timeout },
        { "expired_slot_is_reused", test_expired_slot_is_reused },
    };
    return rc_run_tests("session", cases, (int)(sizeof(cases) / sizeof(cases[0])));
}
