// The work to parse long `[` runs grows linearly (#770): each shape at 16k
// characters may cost at most RATIO_LIMIT times its 4k work. A quadratic path
// costs about 16x. Work is the branches the scanner, the parser tables and the
// runtime take, not time, so a count is the same on every runner and one parse
// of each size is enough (#864). One parser is reused, as an editor does.
//
//   bracket-growth INDEX COUNT   every COUNTth shape, from INDEX
//   bracket-growth --rescan      one shape, with a scanner made quadratic
#include <inttypes.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "tree_sitter/api.h"

const TSLanguage *tree_sitter_carve(void);
const TSLanguage *rescanning_language(void);
extern const char *rescan_source;

#define RATIO_LIMIT 4.5
#define SMALL 4000
#define LARGE 16000
// Steps the nested links below may take. They used to have 50 ms, which is
// more than this on any machine that takes under 2 ns a step.
#define NESTED_LIMIT 25000000

typedef struct {
  const char *name;
  const char *head, *unit, *tail;
  // Multiplies both sizes, for a path that is quadratic only over a large
  // constant. 0 means 1.
  size_t scale;
  // Its own limit, for a shape that is quadratic and may not grow faster.
  // 0 means RATIO_LIMIT.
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
    {"unclosed image destinations", "*", "![a](", "\n"},
    {"unclosed image destinations before one )", "*", "![a](", ")\n"},
    {"unclosed image destinations with a pair", "*", "![a]((b)", "\n"},
    {"unclosed image destinations, no line end", "*", "![a](", ""},
    {"unclosed link destinations", "", "[a](", "\n"},
    {"unclosed destinations before a word", "", "[a](", " x\n"},
    {"unclosed destinations with a slash", "", "[a](/", "\n"},
    {"unclosed destinations with a comment", "", "[a]({%c%}", "\n"},
    {"unclosed destinations with a note", "", "[a](^[b]", "\n"},
    {"footnotes before unclosed destinations", "", "[^q]![a](", "\n"},
    {"unclosed stars in a cell (#852)", "| ", "*x ", " |\n"},
    {"unclosed image destinations in a cell (#852)", "| *", "![a](", " |\n"},
    {"the same, glued to the pipe (#852)", "| *", "![a](", "|\n"},
    {"unclosed link destinations in a cell (#852)", "| ", "[a](", " |\n"},
    {"unclosed image destinations in an extension (#852)", ":x[*", "![a](", "]\n"},
    {"underscores behind quotes in a cell", "| ", "a '_a ", " |\n"},
    {"underscores behind code in a cell", "| ", "`c`_a ", " |\n"},
    {"underscores behind footnotes in a cell", "| ", "[^n]_a ", " |\n"},
    {"marks in short cells", "| ", "~|_", " |\n"},
    {"glued marks in short cells", "| ", "=|_", " |\n"},
    {"extensions with an unclosed star", "", ":x[*a] ", "\n"},
    {"stars before unclosed destinations (#853)", "", "*a [b](", "\n"},
    {"underscores before unclosed destinations (#853)", "", "_a [b](", "\n"},
    {"tildes before unclosed destinations (#853)", "", "~a [b](", "\n"},
    {"brackets before unclosed destinations (#853)", "", "[b]([", "\n"},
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
    {"unclosed destinations behind collapsed labels (#861)", "", "[a][](", "\n"},
    {"unclosed destinations behind collapsed labels in a cell (#861)", "| ", "[a][](", " |\n"},
    {"unclosed destinations behind an empty text (#861)", "", "[](", "\n"},
    {"unclosed destinations behind a note and an empty text (#861)", "", "^[a][](", "\n"},
    {"unclosed destinations behind attributed spans (#861)", "", "[a]{.b}[a](", "\n"},
    {"unclosed destinations behind attributed spans in a cell (#861)", "| ", "[a]{k=v}[a](", " |\n"},
    {"unclosed destinations behind attributed spans in an extension (#861)", ":x[", "[a]{.b}[a](", "]\n"},
    {"slashes and unclosed destinations before one far closer (#861)", "", "/a [b](", " x/\n"},
    {"highlight marks and unclosed images before one far closer (#861)", "", "=a ![b](", " x=\n"},
    {"highlight marks before one far closer in an extension (#861)", ":x[", "=a ", " x=]\n"},
    {"angle openers before code in an extension (#861)", ":x[", "<a ", "`c`]\n"},
    {"angle openers before a > in code in an extension (#861)", ":x[", "<a ", "`>`]\n"},
    {"angle openers in brackets in an extension (#861)", ":x[", "[<a] ", "]\n"},
    {"underscores and links with a hyphen before one far closer (#861)", "", "_b [c-d](u) ", " x_\n"},
    {"underscores and links with a star before one far closer (#861)", "", "_a [b *c](u) ", " x_\n"},
    {"underscores and links before one far closer in a label (#861)", "[", "_b [c](u) ", "x_](u)\n"},
    {"underscores and links before one far closer in an extension (#861)", ":x[", "_b [c](u) ", " x_]\n"},
    {"underscores and links before one far closer in a braced span (#861)", "{*", "_b [c](u) ", " x_*}\n"},
    {"underscores, code and links before one far closer (#861)", "", "_b `c` [d](u) ", " x_\n"},
    {"closed brackets and parentheses before a quote (#861)", "", "](", " \"x\"\n"},
    {"destinations of 65 characters behind labels (#861)", "", "[a][b](xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "\n"},
    {"notes and unclosed destinations in a cell (#861)", "| ", "^[a](", " |\n"},
    {"unclosed destinations behind attributed spans in a late extension (#866)", "[a](:x[", "[a]{.b}[a](", "]\n"},
    {"empty texts before 32 parentheses (#866)", "((((((((((((((((((((((((((((((((((((((((((((((((",
     "[]((((((((((((((((((((((((((((((((", "\n"},
    {"unclosed destinations before a quote (#866)", "", "[a](", " \"x\"\n"},
    {"unclosed destinations behind empty texts before a quote (#866)", "", "[a][](", " \"x\"\n"},
    {"unclosed destinations behind empty texts before one ) (#866)", "", "[a][](", ")\n"},
    {"the same with a pair, before a second destination (#866)", "", "[a][]((x)", " x](u)\n"},
    {"brackets around an unclosed star in an extension (#866)", ":x[", "[b *c] ", "]\n"},
    {"tildes and links with a star in an extension (#866)", ":x[", "~a [b *c](u) ", "]\n"},
    {"unclosed destinations behind attributed spans in an extension in a cell (#866)", "| :x[", "[a]{.b}[a](", "] |\n"},
    {"stars and unclosed destinations in a braced span (#866)", "{*", "*a [b](", " x**}\n"},
    {"unclosed destinations before a quote in a cell (#866)", "| ", "[a](", " \"x\" |\n"},
    {"autolinks with two ( in unclosed destinations (#866)", "", "[a][](<a:((>", "\n"},
    {"autolinks with nine ( in unclosed destinations (#866)", "", "[a][](<a:(((((((((>", "\n"},
    {"parentheses before angles that never close (#866)", "", "(<", "\n"},
    {"parentheses before autolinks that never close (#866)", "", "(<a:", "\n"},
    {"autolinks in unclosed destinations in a cell (#866)", "| ", "[a][](<a:((>", " |\n"},
    {"underlines and unclosed destinations in their braced span (#866)", "{_", "_a [b](", " x__}\n"},
    {"highlights and unclosed destinations in their braced span (#866)", "{=", "=a [b](", " x==}\n"},
    {"autolinks with two ( and no destination (#866)", "", "<a:((>", "\n"},
    {"underlines before their braced span's closer (#866)", "{_", "_a ", " x_}\n"},
    {"underlines in a braced span before code (#866)", "{_", "_a ", " x_} `c`\n"},
    {"underlines and comments in a braced span (#866)", "{_", "_a {%c%} ", " x_}\n"},
    {"stars before braces that never close (#866)", "", "*b*{", "\n"},
    {"cells of two ( (#866)", "| ", "((|", " |\n"},
    {"cells of a ( before a | in code (#866)", "| ", "((`a|b`", " |\n"},
    {"one near destination before far ones (#866)", "[a][](",
     "[a][]("
     "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
     "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
     "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
     "yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"
     "yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"
     "yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"
     "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"
     "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"
     "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"
     "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
     "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
     "\n", .scale = 4},
    {"braced insert openers before one closer", "", "{+a ", "+}\n"},
    {"braced delete openers before one closer", "", "{-a ", "-}\n"},
    {"braced strong openers before one closer", "", "{*a ", "*}\n"},
    {"braced emphasis openers before one closer", "", "{/a ", "/}\n"},
    {"braced underline openers before one closer", "", "{_a ", "_}\n"},
    {"braced strike openers before one closer", "", "{~a ", "~}\n"},
    {"braced superscript openers before one closer", "", "{^a ", "^}\n"},
    {"braced subscript openers before one closer", "", "{,a ", ",}\n"},
    {"braced insert openers before one delete closer", "", "{+a ", "-}\n"},
    {"braced delete openers before one insert closer", "", "{-a ", "+}\n"},
    {"braced insert openers before open footnote labels", "", "{+[^a ", "+}\n"},
    {"open footnote labels before one star", "*a ", "[^a ", "*\n"},
    {"open footnote labels behind words before one star", "*a ", "x [^a", "*\n"},
    {"braced openers before slashes and stars", "{+a ", "/*a {*", "\n", .limit = 16},
    {"braced openers before slashes and stars in a cell", "| ", "x {+a /*a ", " |\n", .limit = 16},
    {"footnote labels before slashes and stars in a cell", "| ", "[^a[b] /*a ", " |\n", .limit = 16},
    {"a long word before a period", "See ", "abc123def0", ".pdf\n"},
    // Words of 260 characters, the scanner's LONG_WORD and more.
    {"long words joined by periods (#844)", "",
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
     "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij.",
     "\n"},
};

#define SHAPE_COUNT (sizeof(SHAPES) / sizeof(SHAPES[0]))

// The shape --rescan parses.
#define RESCAN_SHAPE "[! run (CC-1489)"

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

uint64_t carve_work;

// Called on every branch of a file built with -fsanitize-coverage=trace-pc.
// This file is not, so the counter does not count itself.
void __sanitizer_cov_trace_pc(void) { ++carve_work; }

static uint64_t parse_work(TSParser *parser, const char *source, uint32_t length) {
  rescan_source = source;
  uint64_t before = carve_work;
  TSTree *tree = ts_parser_parse_string(parser, NULL, source, length);
  uint64_t work = carve_work - before;
  if (!tree) exit(2);
  ts_tree_delete(tree);
  ts_parser_reset(parser);
  // A build without the instrumentation counts nothing and passes any shape.
  if (work < length) {
    fprintf(stderr, "%" PRIu64 " steps for %u characters: the build is not counted\n", work, length);
    exit(2);
  }
  return work;
}

// Whether the shape grows faster than RATIO_LIMIT.
static bool grows_too_fast(TSParser *parser, const Shape *shape) {
  uint32_t small_length, large_length;
  size_t scale = shape->scale ? shape->scale : 1;
  char *small = build(shape, SMALL * scale, &small_length);
  char *large = build(shape, LARGE * scale, &large_length);
  uint64_t small_work = parse_work(parser, small, small_length);
  uint64_t large_work = parse_work(parser, large, large_length);
  double ratio = (double)large_work / (double)small_work;
  bool over = ratio > (shape->limit ? shape->limit : RATIO_LIMIT);
  printf("%s %-30s %zuk %10.3f M  %zuk %10.3f M  ratio %5.2f\n", over ? "FAIL" : "ok  ",
         shape->name, SMALL * scale / 1000, small_work / 1e6, LARGE * scale / 1000,
         large_work / 1e6, ratio);
  free(small);
  free(large);
  return over;
}

// Nested links inside text brackets: a note that splits parse versions the
// grammar merges made this hang (CC-1567). It takes about 0.6 M steps.
static bool nested_links_hang(TSParser *parser) {
  const char *nested = "^*[*[[*^*[*[[*^*[*[[*^*[*x](u)^]]](u)^]]](u)^]]](u)\n";
  uint64_t work = parse_work(parser, nested, (uint32_t)strlen(nested));
  bool over = work > NESTED_LIMIT;
  printf("%s %-30s %10.3f M (limit %.0f M)\n", over ? "FAIL" : "ok  ", "CC-1567 nested links",
         work / 1e6, NESTED_LIMIT / 1e6);
  return over;
}

int main(int argc, char **argv) {
  bool rescan = argc == 2 && !strcmp(argv[1], "--rescan");
  size_t index = argc == 3 ? strtoul(argv[1], NULL, 10) : 0;
  size_t count = argc == 3 ? strtoul(argv[2], NULL, 10) : 0;
  if (!rescan && index >= count) {
    fprintf(stderr, "usage: bracket-growth INDEX COUNT | --rescan\n");
    return 2;
  }
  setvbuf(stdout, NULL, _IOLBF, BUFSIZ);
  TSParser *parser = ts_parser_new();
  const TSLanguage *language = rescan ? rescanning_language() : tree_sitter_carve();
  if (!parser || !ts_parser_set_language(parser, language)) return 2;
  bool failed = false;
  if (rescan) {
    // Many tokens, unlike a bare `[` run. The same shape passes above with the
    // real scanner.
    size_t i = 0;
    while (strcmp(SHAPES[i].name, RESCAN_SHAPE)) ++i;
    failed = grows_too_fast(parser, &SHAPES[i]);
  } else {
    // The nested links count as the shape after the last one.
    for (size_t i = index; i <= SHAPE_COUNT; i += count) {
      failed |= i < SHAPE_COUNT ? grows_too_fast(parser, &SHAPES[i]) : nested_links_hang(parser);
    }
  }
  ts_parser_delete(parser);
  return failed ? 1 : 0;
}
