/* Minimal test runner: no framework. RC_CHECK records a failure and keeps going. */
#ifndef RC_TEST_H
#define RC_TEST_H

#include <stdio.h>

static int g_rc_checks = 0;
static int g_rc_failures = 0;

#define RC_CHECK(cond) rc_check_impl((cond) ? 1 : 0, #cond, __FILE__, __LINE__)

static inline void rc_check_impl(int ok, const char *expr, const char *file, int line)
{
    g_rc_checks++;
    if (!ok) {
        g_rc_failures++;
        fprintf(stderr, "FAIL %s:%d: %s\n", file, line, expr);
    }
}

typedef void (*rc_test_fn)(void);
typedef struct { const char *name; rc_test_fn fn; } rc_test_case_t;

/* Runs every case; returns the process exit code (0 = all passed). */
static inline int rc_run_tests(const char *suite, const rc_test_case_t *cases, int count)
{
    for (int i = 0; i < count; i++) {
        int before = g_rc_failures;
        cases[i].fn();
        printf("%s %s.%s\n", g_rc_failures == before ? "ok  " : "FAIL", suite, cases[i].name);
    }
    printf("%s: %d tests, %d checks, %d failed\n", suite, count, g_rc_checks, g_rc_failures);
    return g_rc_failures == 0 ? 0 : 1;
}

#endif /* RC_TEST_H */
