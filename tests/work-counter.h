// Forced into every counted file by scripts/bracket-growth.mjs. The compiler
// calls __sanitizer_cov_trace_pc once per branch taken, which sees every loop
// but not the bytes a libc call walks, so those calls add their length.
#ifndef CARVE_WORK_COUNTER_H_
#define CARVE_WORK_COUNTER_H_

#include <stddef.h>
#include <stdint.h>
#include <string.h>

extern uint64_t carve_work;

// About what one branch costs next to a vectorized copy.
#define CARVE_BYTES_PER_WORK 32

static inline size_t carve_counted(size_t bytes) {
  carve_work += bytes / CARVE_BYTES_PER_WORK;
  return bytes;
}

// The macro's own name does not expand again inside it, so each still reaches
// the real function.
#undef memcpy
#undef memmove
#undef memset
#undef memcmp
#define memcpy(to, from, bytes) memcpy(to, from, carve_counted(bytes))
#define memmove(to, from, bytes) memmove(to, from, carve_counted(bytes))
#define memset(to, value, bytes) memset(to, value, carve_counted(bytes))
#define memcmp(a, b, bytes) memcmp(a, b, carve_counted(bytes))

#endif
