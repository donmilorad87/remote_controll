/* RemoteControl — connected-mobile slot table.
   Pure functions (time passed in) so the rules are unit-tested in tests/c/test_session.c:
   CONNECT claims a slot, only known senders may send events, silence > timeout frees the slot. */

#ifndef RC_SESSION_H
#define RC_SESSION_H

#include <assert.h>
#include <stdbool.h>
#include <stddef.h>
#include <string.h>
#include <time.h>

#ifdef _WIN32
    #include <winsock2.h>
#else
    #include <netinet/in.h>
#endif

#define RC_MAX_MOBILES          8
#define RC_SESSION_TIMEOUT_SEC  30

typedef struct {
    bool                active;
    struct sockaddr_in  addr;
    time_t              last_seen;
} rc_mobile_slot_t;

/* Index of the active slot for this sender (IP + port), or -1. */
static inline int rc_session_find(const rc_mobile_slot_t *slots, size_t count,
                                  const struct sockaddr_in *addr)
{
    assert(slots != NULL);
    assert(addr != NULL);
    for (size_t i = 0; i < count && i < RC_MAX_MOBILES; i++) {
        if (slots[i].active &&
            slots[i].addr.sin_addr.s_addr == addr->sin_addr.s_addr &&
            slots[i].addr.sin_port == addr->sin_port) {
            return (int)i;
        }
    }
    return -1;
}

/* Known sender: refresh last_seen and return true. Unknown: false. */
static inline bool rc_session_touch(rc_mobile_slot_t *slots, size_t count,
                                    const struct sockaddr_in *addr, time_t now)
{
    assert(slots != NULL);
    assert(addr != NULL);
    int idx = rc_session_find(slots, count, addr);
    if (idx < 0) return false;
    slots[idx].last_seen = now;
    return true;
}

/* CONNECT: reuse the sender's slot or claim a free one. Returns the index, or -1 when full. */
static inline int rc_session_connect(rc_mobile_slot_t *slots, size_t count,
                                     const struct sockaddr_in *addr, time_t now)
{
    assert(slots != NULL);
    assert(addr != NULL);
    int idx = rc_session_find(slots, count, addr);
    for (size_t i = 0; idx < 0 && i < count && i < RC_MAX_MOBILES; i++) {
        if (!slots[i].active) idx = (int)i;
    }
    if (idx < 0) return -1;
    slots[idx].active = true;
    slots[idx].addr = *addr;
    slots[idx].last_seen = now;
    return idx;
}

/* Frees slots silent for more than RC_SESSION_TIMEOUT_SEC. Returns how many were freed. */
static inline int rc_session_expire(rc_mobile_slot_t *slots, size_t count, time_t now)
{
    assert(slots != NULL);
    assert(count <= RC_MAX_MOBILES);
    int freed = 0;
    for (size_t i = 0; i < count && i < RC_MAX_MOBILES; i++) {
        if (slots[i].active && (now - slots[i].last_seen) > RC_SESSION_TIMEOUT_SEC) {
            slots[i].active = false;
            freed++;
        }
    }
    return freed;
}

#endif /* RC_SESSION_H */
