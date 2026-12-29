// A known quadratic parser for scripts/bracket-growth.mjs to fail: the real
// grammar, with a scanner that first walks the whole document at every token,
// as a lookahead that remembers nothing does.
#include "tree_sitter/parser.h"

const TSLanguage *tree_sitter_carve(void);

const char *rescan_source = "";

static bool rescan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
  static volatile unsigned closers;
  for (const char *at = rescan_source; *at; ++at) {
    if (*at == ']') ++closers;
  }
  return tree_sitter_carve()->external_scanner.scan(payload, lexer, valid_symbols);
}

const TSLanguage *rescanning_language(void) {
  static TSLanguage language;
  language = *tree_sitter_carve();
  language.external_scanner.scan = rescan;
  return &language;
}
