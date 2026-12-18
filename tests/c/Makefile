# C unit tests for desktop/shared. `make` builds and runs all; `make TESTS="test_protocol"` runs a subset.
CC ?= gcc
CFLAGS = -Wall -Wextra -Werror -std=c11 -D_DEFAULT_SOURCE -g -I../../desktop/shared -fsanitize=address,undefined
TESTS ?= $(basename $(wildcard test_*.c))

.PHONY: all clean
all: $(addprefix build/,$(TESTS))
	@set -e; for t in $^; do ./$$t; done

build/%: %.c rc_test.h $(wildcard ../../desktop/shared/*.h)
	@mkdir -p build
	$(CC) $(CFLAGS) -o $@ $<

clean:
	rm -rf build
