// Parse time of long `[` runs grows linearly (#770): each shape at 16k
// characters may cost at most RATIO_LIMIT times its 4k time (a shape may set
// its own sizes and limit). A quadratic path costs about 16x. One parser is
// reused, as an editor does, and each size keeps its fastest of ROUNDS parses
// so a busy runner does not fail it.
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "tree_sitter/api.h"

const TSLanguage *tree_sitter_carve(void);

// The work is exactly linear; the wall time of a 4x larger tree runs a few
// percent over 4x from memory effects alone.
#define RATIO_LIMIT 4.5
#define ROUNDS 7
#define SMALL 4000
#define LARGE 16000

typedef struct {
  const char *name;
  const char *head, *unit, *tail;
  // Multiplies both sizes, for a path that is quadratic only over a large
  // constant. 0 means 1.
  size_t scale;
  // Replaces RATIO_LIMIT where memory effects alone come close to it.
  double limit;
} Shape;

static const Shape SHAPES[] = {
    {"[ run", "", "[", "\n"},
    {"[ run, then a] (x) (CC-1477)", "", "[", "a] (x)\n"},
    {"[! run (CC-1489)", "", "[!", "\n"},
    {"[[[x](u) repeated", "", "[[[x](u)", "\n"},
    {"[ run in a cell", "| a | ", "[", " |\n"},
    {"[ run in a cell, then a] (x)", "| a | ", "[", "a] (x) |\n"},
    {"[! run in a cell", "| a | ", "[!", " |\n"},
    {"refused ^[ [b] notes", "", "^[ [b] x ", "\n"},
    {"refused ^[ [^[b]] notes", "", "^[ [^[b]] x ", "\n"},
    {"refused ^[ notes, one per line", "", "^[ b x\n", "\n"},
    {"[b] in a block quote (#790)", "> ", "[b] ", "\n"},
    {"refused notes in a block quote (#790)", "> ", "^[ [^b] ] ", "\n"},
    {"braced comments in a list item (#790)", "1. ", "{%c%}. ", "\n"},
    {"refused notes, one per quoted line", "", "> ^[ [ b ]\n", "\n"},
    {"refused notes holding a braced comment (#791)", "", "^[ {%c%} x ", "\n"},
    {"refused glued ^[^ notes (#791)", "", "^[^[b] x ", "\n"},
    {"escaped caret before [^] (#791)", "", "\\^[ [^] ", "\n"},
    {"refused notes, one per list item (#793)", "", "- \\^[ [ b ]\n", "\n"},
    {"open labels, one per list item (#793)", "", "- ^[ [^[b\n", "\n"},
    {"refused notes in a list item (#793)", "- ", "^[ [^[b]] x ", "\n"},
    {"refused notes in a heading (#795)", "# ", "^[ [b] x ", "\n"},
    {"refused notes, one per table row (#795)", "", "| ^[ [b] x |\n", "\n"},
    {"escaped caret before [^], one per item (#793)", "", "1. \\^[ [^]\n", "\n"},
    {"glued ^[^ notes with no ] ahead (#794)", "", "^[^{%c%}. ", "\n"},
    {"glued ^[^ notes in a heading (#794)", "# ", "^[^[b]. ", "\n"},
    {"glued ^[^ notes in a row (#794)", "| ", "^[^[b] x", " |\n"},
    {"glued ^[^[[b]] notes (#794)", "", "^[^[[b]] ", "\n"},
    {"comments behind \\^[ in a row (#796)", "| ", "\\^[ {%c%} x ", " |\n"},
    {"caret pairs behind \\^[ in a row (#796)", "| ", "\\^[ ^[b] x ", " |\n"},
    {"image brackets around a line comment", "", "![a %% b] c\n", "\n"},
    {"unclosed image brackets around a line comment", "", "![a [b] %% c]\n", "\n"},
    {"image openers behind a star and a comment", "*", "![a* %% b\n", "\n"},
    {"stars before unclosed images with comments", "", "*x ![a* %% b\n", "\n"},
    {"refused notes with an opener in code", "", "^[ [^[b]] x `[` ", "\n"},
    {"unclosed images behind a star", "*", "![a ", "\n"},
    {"unclosed images before one closer", "*x /x _x ~x =x ^x ,x ", "![a ", "]\n", .scale = 8},
    {"unclosed image destinations", "*", "![a](", "\n", .limit = 6},
    {"unclosed image destinations before one )", "*", "![a](", ")\n", .limit = 6},
    {"unclosed image destinations with a pair", "*", "![a]((b)", "\n", .limit = 6},
    {"unclosed image destinations, no line end", "*", "![a](", "", .limit = 6},
    {"unclosed link destinations", "", "[a](", "\n", .limit = 6},
    {"unclosed destinations before a word", "", "[a](", " x\n", .limit = 6},
    {"unclosed destinations with a slash", "", "[a](/", "\n", .limit = 6},
    {"unclosed destinations with a comment", "", "[a]({%c%}", "\n", .limit = 6},
    {"unclosed destinations with a note", "", "[a](^[b]", "\n", .limit = 6},
    {"footnotes before unclosed destinations", "", "[^q]![a](", "\n", .limit = 6},
    {"unclosed stars in a cell (#852)", "| ", "*x ", " |\n"},
    {"unclosed image destinations in a cell (#852)", "| *", "![a](", " |\n"},
    {"the same, glued to the pipe (#852)", "| *", "![a](", "|\n"},
    {"unclosed link destinations in a cell (#852)", "| ", "[a](", " |\n", .limit = 6},
    {"unclosed image destinations in an extension (#852)", ":x[*", "![a](", "]\n"},
    {"underscores behind quotes in a cell", "| ", "a '_a ", " |\n"},
    {"underscores behind code in a cell", "| ", "`c`_a ", " |\n"},
    {"underscores behind footnotes in a cell", "| ", "[^n]_a ", " |\n"},
    {"marks in short cells", "| ", "~|_", " |\n"},
    {"glued marks in short cells", "| ", "=|_", " |\n"},
    {"extensions with an unclosed star", "", ":x[*a] ", "\n"},
    {"stars before unclosed destinations (#853)", "", "*a [b](", "\n", .limit = 6},
    {"underscores before unclosed destinations (#853)", "", "_a [b](", "\n", .limit = 6},
    {"tildes before unclosed destinations (#853)", "", "~a [b](", "\n", .limit = 6},
    {"brackets before unclosed destinations (#853)", "", "[b]([", "\n", .limit = 6},
    {"notes with a bracket in code", "", "^[a `[` b] ", "\n"},
    {"refused notes with a closer in code", "", "^[a `]` b ", "\n"},
    {"refused ^[ [^[b]] notes with code", "", "^[ [^[b]] x `q` ", "\n"},
    {"glued ^[^ notes with code in a row", "| ", "^[^[b] x `q` ", " |\n"},
    {"stars before notes that hold one", "", "*x ^[b* c] ", "\n"},
    {"unclosed stars in and before notes", "", "*x ^[*b c] ", "\n"},
    {"unclosed destinations in an extension (#856)", ":x[", "[a](", "]\n"},
    {"stars before unclosed destinations in an extension (#856)", ":x[", "*a [b](", "]\n"},
    {"notes before unclosed destinations in an extension (#856)", ":x[", "^[a](", "]\n"},
    {"stars before unclosed images in an extension (#856)", ":x[", "*a ![b](", "]\n"},
    {"word stars before one far closer (#856)", "", "*a*b ", " x*\n"},
    {"stars and unclosed destinations before one far closer (#856)", "", "*a [b](", " x*\n"},
    {"word slashes before one far closer (#856)", "", "/a/b ", " x/\n"},
    {"word stars before one far closer in a cell (#856)", "| ", "*a*b ", " x* |\n"},
    {"word stars before one far closer in an extension (#856)", ":x[", "*a*b ", " x*]\n"},
    {"brackets in an extension (#856)", ":x[", "[a] ", "]\n"},
    {"notes in an extension (#856)", ":x[", "^[a] ", "]\n"},
    {"unclosed destinations behind code in a cell (#856)", "| ", "[a](`c` ", " |\n"},
    {"unclosed destinations behind labels (#859)", "", "[a][a](", "\n"},
    {"unclosed destinations behind labels in a cell (#859)", "| ", "[a][a](", " |\n"},
    {"unclosed destinations behind labels in an extension (#859)", ":x[", "[a][a](", "]\n"},
    {"unclosed destinations behind an extension name (#859)", "", ":x[a][a](", "\n"},
    {"unclosed destinations behind an extension name in a cell (#859)", "| ", ":x[a][a](", " |\n"},
    {"attributed spans (#859)", "", "[a]{.b} ", "\n"},
    {"extensions in an extension (#859)", ":x[", ":y[a] ", "]\n"},
    {"autolinks in an extension (#859)", ":x[", "<https://a.b> ", "]\n"},
    {"escaped brackets in an extension (#859)", ":x[", "\\] ", "]\n"},
    {"angle openers in an extension (#859)", ":x[", "<a ", "]\n"},
    {"angle openers before one > in an extension (#859)", ":x[", "<a ", " x>]\n"},
    {"highlight marks and unclosed destinations before one far closer (#859)", "", "=a [b](", " x=\n"},
    {"underscores and unclosed destinations before one far closer (#859)", "", "_a [b](", " x_\n"},
    {"highlight marks and links before one far closer (#859)", "", "=a [b](u) ", " x=\n"},
    {"combined marks before one far closer (#859)", "", "/*a ", " x*/\n"},
    {"a long word before a period", "See ", "abc123def0", ".pdf\n"},
    // Words of 260 characters, the scanner's LONG_WORD and more.
    {"long words joined by periods (#844)", "",
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij.",
     "\n"},
};

static char *build(const Shape *shape, size_t chars, uint32_t *length) {
  size_t head = strlen(shape->head), unit = strlen(shape->unit), tail = strlen(shape->tail);
  size_t units = chars / unit;
  char *source = malloc(head + units * unit + tail + 1);
  if (!source) exit(2);
  char *at = source;
  memcpy(at, shape->head, head);
  at += head;
  for (size_t i = 0; i < units; ++i, at += unit) memcpy(at, shape->unit, unit);
  memcpy(at, shape->tail, tail);
  at += tail;
  *at = '\0';
  *length = (uint32_t)(at - source);
  return source;
}

static double now_ms(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}

static double parse_ms(TSParser *parser, const char *source, uint32_t length) {
  double start = now_ms();
  TSTree *tree = ts_parser_parse_string(parser, NULL, source, length);
  double elapsed = now_ms() - start;
  if (!tree) exit(2);
  ts_tree_delete(tree);
  ts_parser_reset(parser);
  return elapsed;
}

int main(void) {
  TSParser *parser = ts_parser_new();
  if (!parser || !ts_parser_set_language(parser, tree_sitter_carve())) return 2;
  int failed = 0;
  for (size_t i = 0; i < sizeof(SHAPES) / sizeof(SHAPES[0]); ++i) {
    uint32_t small_length, large_length;
    size_t scale = SHAPES[i].scale ? SHAPES[i].scale : 1;
    double limit = SHAPES[i].limit > 0 ? SHAPES[i].limit : RATIO_LIMIT;
    char *small = build(&SHAPES[i], SMALL * scale, &small_length);
    char *large = build(&SHAPES[i], LARGE * scale, &large_length);
    double small_ms = 1e18, large_ms = 1e18;
    // Interleaved, so a load spike hits both sizes alike.
    for (int round = 0; round < ROUNDS; ++round) {
      double s = parse_ms(parser, small, small_length);
      double l = parse_ms(parser, large, large_length);
      if (s < small_ms) small_ms = s;
      if (l < large_ms) large_ms = l;
    }
    double ratio = large_ms / small_ms;
    bool over = ratio > limit;
    printf("%s %-30s %zuk %8.2f ms  %zuk %8.2f ms  ratio %5.2f\n", over ? "FAIL" : "ok  ",
           SHAPES[i].name, SMALL * scale / 1000, small_ms, LARGE * scale / 1000, large_ms, ratio);
    failed |= over;
    free(small);
    free(large);
  }

  // Nested links inside text brackets: a note that splits parse versions the
  // grammar merges made this hang (CC-1567).
  const char *nested = "^*[*[[*^*[*[[*^*[*[[*^*[*x](u)^]]](u)^]]](u)^]]](u)\n";
  double nested_ms = 1e18;
  for (int round = 0; round < ROUNDS; ++round) {
    double ms = parse_ms(parser, nested, (uint32_t)strlen(nested));
    if (ms < nested_ms) nested_ms = ms;
  }
  bool slow = nested_ms > 50.0;
  printf("%s %-30s %8.2f ms (limit 50 ms)\n", slow ? "FAIL" : "ok  ", "CC-1567 nested links",
         nested_ms);
  failed |= slow;

  ts_parser_delete(parser);
  return failed ? 1 : 0;
}
