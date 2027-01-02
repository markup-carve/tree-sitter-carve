const ELEMENT_PRECEDENCE = 100;
// C2-I-094: both inline and leaf names end in a letter or digit.
const EXTENSION_NAME = /(?:[A-Za-z]|[A-Za-z_][A-Za-z0-9_-]*[A-Za-z0-9])/;

// A mention's or a tag's name, `tagName` in resources/carve-core.ohm.
const NAME = /[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)*/;
const NAME_WORD_END = /(?:[a-zA-Z0-9_-]+\.)*[a-zA-Z0-9_-]*[a-zA-Z0-9_]/;
const NAME_DASH_END = /(?:[a-zA-Z0-9_-]+\.)*[a-zA-Z0-9_-]*-/;
// A mention's or a tag's own name holds at least one letter (C2-I-092).
const NAME_WITH_LETTER =
  /(?:[0-9_-]+\.)*[0-9_-]*[a-zA-Z](?:(?:[a-zA-Z0-9_-]|\.[a-zA-Z0-9_-])*(?:[a-zA-Z0-9_]|\.[a-zA-Z0-9_]))?/;
// A sigil's run directly followed by a non-ASCII letter, number or mark
// starts no form (C2-I-092); spelled as one longer token, it stays text.
// The generated lexer does not class the emoji past U+FFFF as `\p{S}`, so
// those planes are excluded by range: `#tag😀` is the tag `#tag`.
const SIGIL_RUN_BEFORE_LETTER = new RegExp(
  "[#@][a-zA-Z0-9_.-]*[^\\x00-\\x7F\\p{Z}\\p{P}\\p{S}\\p{C}\\u{1F000}-\\u{1FFFF}]",
  "u",
);

// `url = scheme, ':', {url_char}+`: outside ASCII a url_char is anything but
// whitespace, a format character (Cf) or a control character (Cc).
const AUTOLINK_URL =
  /[a-zA-Z][a-zA-Z0-9+.-]*:([a-zA-Z0-9\-._~:/?#\[\]@!$&'()*+,;=%]|[^\x00-\x7F\p{Cf}\p{Cc}\p{White_Space}])+/;
const AUTOLINK_EMAIL = /[a-zA-Z0-9._+-]+@[a-zA-Z0-9._+-]+\.[a-zA-Z]+/;

// A table cell's leading marker run: the kind marker, the alignment run and the
// attribute block (space-padded only, CARVE-P4-001), ending at the one space `cell_padding` spells
// (`header_cell` and `data_cell` in resources/grammar.ebnf).
//
// ONE TOKEN, because the decision needs the whole run. Spelled as parts, the
// lexer commits to the `{` at the head of every cell, and `|{.total}99 |` -
// which carries no padding space, so PART 9 section 5 T11 leaves every
// character of it as content - had no reading left and ERRORed. The payload
// pattern is the one `scan_valid_inline_attribute` accepts minus its comment
// form, so a payload this does not match keeps the literal reading it has
// today. The token covers the padding space as well: an internal token cannot
// end before its last character.
const CELL_ATTR_ITEM =
  "(?:\\.[A-Za-z0-9_][A-Za-z0-9_-]*" +
  "|#[A-Za-z0-9_][A-Za-z0-9_-]*" +
  "|:[A-Za-z][A-Za-z0-9-]*" +
  "|[A-Za-z_][A-Za-z0-9_-]*(?:=(?:\"[^\"\\r\\n]*\"|'[^'\\r\\n]*'|[^\\s\"'{}]+))?)";
const CELL_ALIGNMENT = "(?:[<>~][\\^~v]?|\\?[\\^~v])";
const CELL_ATTR_LIST = CELL_ATTR_ITEM + "(?: +" + CELL_ATTR_ITEM + ")*";
// In 0.2 alignment is inside the first brace block, directly before any
// attributes. A mark outside braces is cell text (C2-B-171, C2-B-182).
// A bare key does not start with `_` (C2-I-031), so `{_a_}` stays a braced
// underline.
const ATOM_ITEM = CELL_ATTR_ITEM.replace(
  "|[A-Za-z_][A-Za-z0-9_-]*(?:=",
  "|[A-Za-z][A-Za-z0-9_-]*|[A-Za-z_][A-Za-z0-9_-]*(?:=",
)
  .replace(/\)\?\)$/, "))")
  // An unquoted value holds no backslash and no pipe (C2-I-032).
  .replace("[^\\s\"'{}]+", "[^\\s\"'{}\\\\|]+");
const ATTRIBUTE_ATOM = new RegExp(
  "\\{[ ]*" + ATOM_ITEM + "(?:[ ]+" + ATOM_ITEM + ")*[ ]*\\}",
);
// `{{ #a }}` has no path (C2-N-089): its second brace opens an attribute
// block, which holds no tag.
const SECTION_ONLY_INCLUDE = new RegExp(
  "\\{\\{[ ]*#[A-Za-z0-9_][A-Za-z0-9_-]*(?:[ ]+" + ATOM_ITEM + ")*[ ]*\\}",
);
// Words of a footnote label. A word that starts with `%%` starts a comment, so
// only the word glued to the caret may (C2-I-077).
const LABEL_CHAR = "(?:[^\\]\\\\\\r\\n \\t%]|\\\\[^\\r\\n])";
const LABEL_WORD = `(?:${LABEL_CHAR}(?:${LABEL_CHAR}|%)*|%(?:${LABEL_CHAR}(?:${LABEL_CHAR}|%)*)?)`;
const LABEL_WORDS = `${LABEL_WORD}(?:[ \\t]+${LABEL_WORD})*[ \\t]*`;
const FOOTNOTE_LABEL = new RegExp(
  `(?:(?:${LABEL_CHAR}|%)+(?:[ \\t]+(?:${LABEL_WORDS})?)?|` +
    `[ \\t]*(?:\\r?\\n[ \\t]*)?${LABEL_WORDS})` +
    `(?:\\r?\\n[ \\t]*${LABEL_WORDS})*(?:\\r?\\n[ \\t]*)?`,
);
const CELL_MARKER_RUN = new RegExp(
  "=?\\{(?:" +
    CELL_ALIGNMENT +
    "(?: *" +
    CELL_ATTR_LIST +
    ")? *| *" +
    CELL_ATTR_LIST +
    " *)\\} ",
);

// The inline element alternatives, shared by ordinary inline content and by a
// note's content. `options.notes: false` drops the note, the footnote
// reference and the `[^` fallback opener.
function inlineElement($, options) {
  const notes = options.notes !== false;
  const cells = options.cells === true;
  const title = options.title === true;
  return prec.left(
    choice(
      // Span is declared separately because it always parses an `inline_attribute`,
      // while the attribute is optional for everything else.
      $.span,
      // TEXT TAKES NO ATTRIBUTE BLOCK. An inline attribute attaches to an
      // ELEMENT: `*b*{.c}` and `` `c`{.c} `` carry one, `y{.c}` and
      // `a--{.c}` are literal braces in the language. Spelled on every
      // alternative, the block attached to a word run too, and the run it
      // swallowed took the rest of the line's reading with it.
      choice(
        // Empty; the scanner returns it to keep a note's state change when
        // the token right behind a closer is the internal lexer's.
        $._after_bare_closer,
        seq($._mark_before_span, "!"),
        $._smart_punctuation,
        $.typographic_sign,
        ...(options.braced ? [$.braced_operator_run] : [$.operator_run]),
        $.backslash_escape,
        $.hard_line_break,
        // An EMPTY braced pair is literal text, and it has to be recognized
        // BEFORE any of the openers below can commit - see
        // `_empty_braced_pair`.
        $._empty_braced_pair,
        // A NUL byte is one character of content, handed over by the
        // external scanner because no character class can match it.
        $._nul_byte,
        $._include_open_fallback,
        $._section_only_include_text,
        seq($._extension_marker, $._extension_literal_check),
        // Word runs that ABSORB a glued mention / tag / symbol, which is
        // how the leading word-boundary guard is enforced without
        // lookbehind (see _glued_* below).
        seq($._glued_mention, repeat($._glued_marker)),
        seq($._glued_tag, repeat($._glued_marker)),
        $._glued_symbol,
        $._glued_extension_name,
        $._colon_extension_text,
        $._sigil_run_text,
        $._sigil_name_text,
        $._attribute_atom_text,
        // Text and the symbol fallback matches everything not matched elsewhere.
        notes ? $._symbol_fallback : $._note_symbol_fallback,
        $._literal_run,
        $._bold_italic_literal_lt,
        $._text,
        // One literal `-` inside a braced delete, where the next is its
        // closer's. See `em_dash`.
        $._delete_dash,
        // Constructs that take no attributes: a block glued to one is text.
        $.snippet_use,
        prec.dynamic(
          ELEMENT_PRECEDENCE,
          seq($.mention, repeat($._glued_marker)),
        ),
        prec.dynamic(ELEMENT_PRECEDENCE, seq($.tag, repeat($._glued_marker))),
        $.auto_text_link,
        $.raw_inline,
        $.braced_comment,
        title
          ? alias($._title_trailing_comment, $.trailing_comment)
          : cells
            ? alias($._cell_trailing_comment, $.trailing_comment)
            : $.trailing_comment,
        $._todo_highlights,
        ...(notes
          ? [
              prec.dynamic(
                2 * ELEMENT_PRECEDENCE,
                alias($._bracket_footnote_reference, $.footnote_reference),
              ),
            ]
          : []),
      ),
      // The brace's own fallback stays available behind text: it is what lets
      // the scanner decide a `{` that opens no attribute, and without it the
      // brace is one more text character and the decision never happens.
      seq(
        choice(
          notes ? $._symbol_fallback : $._note_symbol_fallback,
          $._literal_run,
          $._text,
        ),
        $._curly_bracket_span_fallback,
      ),
      seq(
        choice(
          // Elements containing other inline elements needs to have the same precedence level
          // so we can choose the element that's closed first.
          //
          // For example:
          //
          //     *[x](y*)
          //
          // Should parse a strong element instead of a link because it's closed before the link.
          //
          // They also need a higher precedence than the fallback tokens so that:
          //
          //     _a_
          //
          // Is parsed as emphasis instead of just text with `_symbol_fallback` tokens.
          prec.dynamic(2 * ELEMENT_PRECEDENCE, $.bold_italic),
          prec.dynamic(ELEMENT_PRECEDENCE, $.emphasis),
          prec.dynamic(ELEMENT_PRECEDENCE, $.strong),
          prec.dynamic(ELEMENT_PRECEDENCE, $.underline),
          prec.dynamic(ELEMENT_PRECEDENCE, $.strikethrough),
          prec.dynamic(ELEMENT_PRECEDENCE, $.highlighted),
          prec.dynamic(ELEMENT_PRECEDENCE, $.superscript),
          prec.dynamic(ELEMENT_PRECEDENCE, $.subscript),
          prec.dynamic(ELEMENT_PRECEDENCE, $.insert),
          prec.dynamic(ELEMENT_PRECEDENCE, $.delete),
          $.editorial_comment,
          // A note's content recognizes neither a note nor a footnote
          // reference, so both drop out there and stay the literal text
          // the spec says they are (corpus 309).
          ...(notes
            ? [
                prec.dynamic(ELEMENT_PRECEDENCE, $.inline_note),
                prec.dynamic(2 * ELEMENT_PRECEDENCE, $.footnote_reference),
                prec.dynamic(ELEMENT_PRECEDENCE, $._caret_link),
              ]
            : []),
          prec.dynamic(ELEMENT_PRECEDENCE, $._image),
          prec.dynamic(ELEMENT_PRECEDENCE, $._link),
          prec.dynamic(ELEMENT_PRECEDENCE, $.extension_inline),
          $.autolink,
          $.verbatim,
          prec.dynamic(ELEMENT_PRECEDENCE, alias($.inline_math, $.math)),
          $.inline_literal,
          $.symbol,
        ),
        optional(
          // Use precedence for inline attribute as well to allow
          // closure before other elements.
          prec.dynamic(
            2 * ELEMENT_PRECEDENCE,
            field("attribute", $.inline_attribute),
          ),
        ),
      ),
    ),
  );
}

// The payload of an attribute block, shared by the inline spelling and the one
// a table cell carries. A JS helper rather than a rule: the run may be empty,
// and tree-sitter admits an empty match only inline.
function snippetUse($, open) {
  return seq(
    alias(open, "{{"),
    $._space_run,
    "$",
    field("name", $.snippet_name),
    $._space_run,
    "}}",
  );
}

// C2-B-254: an opener may end with a run of glued attribute blocks, glued to
// the part before it or behind spaces. The scanner emits the begin token only
// where that run ends the line, so a misplaced brace stays invalid metadata.
function openerAttributes($) {
  return optional(
    seq(optional($._padding_spaces), field("attributes", $.opener_attributes)),
  );
}

// A first part that opens the div may be followed by further words, kept as
// invalid metadata (C2-B-122).
function openerTail($, invalid) {
  return optional(
    choice(
      seq(
        optional($._padding_spaces),
        field("attributes", $.opener_attributes),
      ),
      field("invalid_metadata", alias(invalid, $.invalid_metadata)),
    ),
  );
}

function attributeArgs($) {
  return optional(alias($._attribute_args, $.args));
}

function frontmatterBody($, opener, unclosed) {
  return choice(
    seq(
      alias(opener, $.frontmatter_marker),
      $._whitespace,
      optional(field("language", alias($.frontmatter_language, $.language))),
      $._newline,
      optional(field("content", $.frontmatter_content)),
      $.frontmatter_marker,
      choice($._newline, $._eof_or_newline),
    ),
    seq(
      alias(unclosed, $.frontmatter_marker),
      $._whitespace,
      optional(field("language", alias($.frontmatter_language, $.language))),
      choice(
        seq(
          $._newline,
          optional(
            field("content", alias($._frontmatter_rest, $.frontmatter_content)),
          ),
        ),
        $._eof_or_newline,
      ),
    ),
  );
}

// The fallback alternatives, shared by ordinary inline content and by a note's
// content. `options.notes: false` drops the `[^` opener.
function symbolFallback($, options) {
  const notes = options.notes !== false;
  return choice(
    // Standalone emphasis and strong markers are required for backtracking
    seq("/", choice($._non_whitespace_check, $._literal_slash_boundary)),
    // The bold-italic opener, whose `*` is external for the reason
    // `bold_italic_begin` gives. A bare one needs its own standalone fallback
    // the way `/` and `*` do - otherwise `/* x/`, where the whitespace check after `/*` fails, has
    // no lexing left at all.
    seq("/", $._non_whitespace_check, $._bold_italic_literal_open_decision),
    "*",
    alias($._literal_star, "*"),
    alias($._literal_slash, "/"),
    "_",
    "~",
    // Single-char highlight/subscript markers also need a standalone
    // fallback so a lone `=` / `,` that does not open a span (e.g. the `=`
    // in a `|=` table header cell, or a comma in prose) becomes literal.
    ",",
    "=",
    // Whitespace sensitive
    // `/*` is a longer token than `/`, so without a branch of its own an
    // unclosed bold-italic could not lose to emphasis at all: the parser
    // commits to `bold_italic_begin` and errors at the end of the line.
    seq(
      seq("/", $._non_whitespace_check, $._bold_italic_literal_open_decision),
      choice($._bold_italic_mark_begin, $._in_fallback),
    ),
    // The BRACED opener needs a fallback branch of its own, exactly as `{*`
    // has had one here all along: `{/`, `{_` and `{~` are their own tokens, so
    // without a branch an unclosed braced span has no lexing left and the line
    // comes back as ERROR rather than as the literal text the spec says it is.
    // `{_foo}` is the reachable shape - carve#1450 stops it from being an
    // attribute line, and until this branch existed it stopped being anything
    // at all. The bare `^`, `,`, `=`, `+` and `-` branches below already pair
    // their braced form the same way.
    // A BRACED opener's literal reading takes `_braced_fallback`, a token of its
    // own that is valid nowhere else. The two readings then need different
    // tokens, so the scanner DECIDES between them instead of handing both one
    // shared token for GLR to race - which is what lets a closer that exists
    // make the literal reading fail to parse, rather than asking dynamic
    // precedence to prefer the leftmost opener, which it cannot say (#316).
    seq("{/", $._braced_fallback),
    seq(
      seq("/", $._non_whitespace_check),
      choice($._emphasis_mark_begin, $._in_fallback),
    ),
    seq("{*", $._braced_fallback),
    seq(
      seq("*", $._non_whitespace_check),
      choice($._strong_mark_begin, $._in_fallback),
    ),
    seq("{_", $._braced_fallback),
    seq(
      seq("_", $._non_whitespace_check),
      choice($._underline_mark_begin, $._in_fallback),
    ),
    seq("{~", $._braced_fallback),
    seq(
      seq("~", $._non_whitespace_check),
      choice($._strikethrough_mark_begin, $._in_fallback),
    ),
    // Not sensitive to whitespace
    seq("{^", $._braced_fallback),
    "^",
    seq("{,", $._braced_fallback),
    seq("{=", $._braced_fallback),
    seq(
      seq("=", $._highlighted_open_check),
      choice($._highlighted_mark_begin, $._in_fallback),
    ),
    seq("{+", $._braced_fallback),
    seq("{-", $._braced_fallback),

    // Bracketed spans
    // A note's content has no footnote reference, so `[^` must not be an
    // opener there either: taken as one it swallows the caret and
    // `[^1]{.k}` comes back as a span over `1` where the spec wants `^1`.
    ...(notes
      ? [
          seq(
            "[^",
            choice(
              $._square_bracket_span_mark_begin,
              $._in_fallback,
              $._caret_bracket_mark_begin,
            ),
          ),
        ]
      : []),
    seq("![", choice($._image_span_mark_begin, $._in_fallback)),
    seq("[", choice($._square_bracket_span_mark_begin, $._in_fallback)),
    seq("(", choice($._parens_span_mark_begin, $._in_fallback)),

    // Autolink
    "<",
    seq("<", $._autolink_body),

    // Math
    "$$",
    "$",

    // Inline literal: a bare `!` that does not open a `` !`…` `` span
    // (no verbatim run follows) falls back to literal text, exactly as a
    // lone `$` does for math.
    "!",

    // Empty link text
    "[]",
  );
}

// The info string, the rest of the opener line and the body are hidden rules:
// as optional slots of one sequence they expand into every combination, about
// 11,000 parser states for each rule that uses them.
function codeBlock($, beginToken) {
  return seq(
    alias(beginToken, $.code_block_marker_begin),
    // Two leading spaces before a word are invalid metadata in 0.2. Offer
    // the scanner's whole-tail token before the whitespace slot consumes
    // those spaces, while a single space still reaches a valid info token.
    optional(
      field(
        "invalid_metadata",
        alias($._container_invalid_metadata, $.invalid_metadata),
      ),
    ),
    // The scanner classifies the opener. Invalid metadata remains a child of
    // the fence in 0.2 (C2-B-122).
    //
    // THIS TOKEN CANNOT SAY SO, because the same characters are TRAILING
    // whitespace on a bare fence - `[ \t]*` here is the two roles at once,
    // and only lookahead tells them apart. Narrowing it to the separator
    // alone turned ``` ```<TAB> ```, ``` ```<SP><SP> ``` and
    // ``` ```<SP><TAB><SP> ``` from code blocks into ERRORs, which no corpus
    // document, sweep or battery could see; `a_whitespace_only_code_fence_tail_is_still_bare`
    // in `bindings/rust/lib.rs` is what sees it now.
    $._whitespace,
    $._code_block_opener_rest,
    $._code_block_body,
  );
}

function includeDirective($, open) {
  return seq(
    open,
    $._include_pad,
    field("path", $.include_path),
    // The section is NOT a slot of its own here. It was, and with the pad
    // between parts no longer mandatory that spelling is ambiguous with the
    // `section` arm of `_include_part`: after `path include_section`
    // nothing decides which of the two produced it, and `tree-sitter
    // generate` refuses the grammar. One arm carries it, and it keeps the
    // same `section` field, so `src/node-types.json` does not move.
    //
    // SPELLED AS AN EXPLICIT CHOICE, not `optional($._include_pad)`. Under
    // the pinned tree-sitter-cli 0.22.6 the `optional` form generates a
    // parser that rejects `{{ c.crv@shift:1 }}` outright, with `generate`
    // exiting 0 and warning nothing; 0.26.8 accepts the same grammar. Do
    // not fold this back while 0.22.6 is the pin.
    repeat(choice(seq($._include_pad, $._include_part), $._include_part)),
    $._include_pad,
    alias("}}", $.include_close),
  );
}

module.exports = grammar({
  name: "carve",

  // A carriage return stays an EXTRA. It reads like the other half of the
  // "carriage returns should simply be ignored" model `advance` used to carry,
  // and dropping it was tried: it costs 45 SECONDS on
  // `248-an-attribute-name-admits-no-colon-3`, a document whose ERROR is
  // recorded and pre-existing, because error recovery then has nothing it may
  // skip. That is reproducible with main's own scanner and an empty list, so it
  // is the extras entry alone and not the scanner (#143). The external scanner
  // sees the terminators it needs to: every regex here stops at a '\r' now, and
  // an extra is only ever taken where no token can start.
  extras: (_) => ["\r"],

  conflicts: ($) => [
    [$._literal_title_open, $._inline_title_open],
    [$.frontmatter, $._nonparagraph_block],
    [$._nonparagraph_block, $.div],
    // After a quoted fence's `_block_close`, a `>` is either the closer's own
    // marker or the enclosing quote's; only the end marker after it decides.
    [$._code_block_body],
    [$.raw_block],
    // An attribute line after `+` is either the attached block or the
    // attribute of the block after it; only that next line decides.
    [$._nonparagraph_block, $._attached_list_continuation],
    // Every conflict naming `_symbol_fallback` is mirrored for the note's
    // variant of it, `_note_symbol_fallback` - same rules, same ambiguity, one
    // alternative fewer - EXCEPT where the note's shorter alternative list
    // makes the ambiguity unreachable and `tree-sitter generate` reports the
    // declaration as unnecessary. A note's content holds no footnote
    // reference and no note, so `footnote_marker_begin` and
    // `_inline_note_begin` never compete with it and are not mirrored. The
    // `^[` opener does not need a declared conflict against the plain
    // fallback either: it is an external token offered last, and its refusal
    // restores the position for the caret's own fallback.
    [$.emphasis_begin, $._symbol_fallback],
    [$.emphasis_begin, $._note_symbol_fallback],
    [$.strong_begin, $._symbol_fallback],
    [$.strong_begin, $._note_symbol_fallback],
    [$.underline_begin, $._symbol_fallback],
    [$.underline_begin, $._note_symbol_fallback],
    [$.strikethrough_begin, $._symbol_fallback],
    [$.strikethrough_begin, $._note_symbol_fallback],
    [$.highlighted_begin, $._symbol_fallback],
    [$.highlighted_begin, $._note_symbol_fallback],
    [$._bracketed_text_begin, $._symbol_fallback],
    [$._bracketed_text_begin, $._note_symbol_fallback],
    [$._image_description_begin, $._symbol_fallback],
    [$._image_description_begin, $._note_symbol_fallback],
    [$.footnote_marker_begin, $._symbol_fallback],
    [$._caret_link_text, $._symbol_fallback],
    [$.inline_math, $._symbol_fallback],
    [$.inline_math, $._note_symbol_fallback],
    [$.block_math, $.inline_math, $._symbol_fallback],
    [$.inline_literal, $._symbol_fallback],
    [$.inline_literal, $._note_symbol_fallback],
    [$.link_text, $._symbol_fallback],
    [$.link_text, $._note_symbol_fallback],
    [$.span, $._symbol_fallback],
    [$.span, $._note_symbol_fallback],
  ],

  inline: ($) => [$._div_title_rest, $._div_label_rest],
  rules: {
    document: ($) =>
      seq(
        optional(alias($._leading_frontmatter, $.frontmatter)),
        repeat($._block_with_section),
      ),

    _leading_frontmatter: ($) =>
      frontmatterBody($, $.frontmatter_marker, $._frontmatter_unclosed_marker),
    frontmatter: ($) =>
      choice(
        frontmatterBody(
          $,
          $._typed_frontmatter_marker,
          $._typed_frontmatter_unclosed_marker,
        ),
        seq(
          repeat1($.block_attribute),
          frontmatterBody(
            $,
            $._attributed_frontmatter_marker,
            $._attributed_frontmatter_unclosed_marker,
          ),
        ),
      ),
    frontmatter_content: ($) => repeat1($._line),
    frontmatter_language: (_) => /[A-Za-z0-9]+/,

    // A section is only valid on the top level, or nested inside other sections.
    // Otherwise standalone headings are used (inside divs for example).
    //
    // `abbreviation_definition` is added here, and NOT in `_block_element`,
    // because it is recognized only at document level (PART 5, NORMATIVE):
    // written inside a block quote, a list item or a div, `*[TERM]: expansion`
    // is not a definition at all, just paragraph text (corpus 179/180/181).
    // A reference/footnote/citation definition is different - those ARE
    // recognized inside a container and hoisted to the document - so they stay
    // in `_block_element`, reachable from every container path. Document level
    // is reached only through this rule (`document` and `section`), never
    // through `_block_with_heading` (list items, divs, footnotes) or a block
    // quote's own content rule, so this single choice point is what keeps an
    // abbreviation definition out of every container in one place.
    _block_with_section: ($) =>
      choice(
        $.section,
        $.frontmatter,
        $._block_element,
        $.abbreviation_definition,
        alias($._blank_abbreviation_line, $.paragraph),
        $._newline,
        $._attribute_run_check,
      ),
    _block_with_heading: ($) =>
      seq(
        optional($._block_quote_continuation),
        choice($.heading, $._block_element, $._newline),
      ),
    _block_element: ($) => choice($._nonparagraph_block, $._paragraph),
    _nonparagraph_block: ($) =>
      choice(
        alias($._refused_plus_line, $.paragraph),
        $.list,
        $.definition_list,
        $.table,
        $.footnote,
        $.div,
        $.leaf_extension,
        $.raw_block,
        $.code_block,
        $.thematic_break,
        $.block_quote,
        alias($.block_math, $.math),
        $.link_reference_definition,
        $.comment_line,
        $.region_marker,
        $.fenced_comment_block,
        $.caption,
        $.block_attribute,
        $.callout_list,
        $._include_block,
        $.snippet_definition,
        $._snippet_block,
      ),

    // A directive alone on its line is a block of one line (C2-B-156); the
    // scanner checks the shape of C2-B-201 to C2-B-204 before it opens one.
    // Weighted, or a paragraph that reads the same line as text outranks the
    // block reading (a quoted fence closer then turns into paragraph text).
    // tree-sitter stores the weight as int16_t: 327 * ELEMENT_PRECEDENCE is the
    // ceiling, and scripts/parser-warnings.mjs fails the build past it.
    _include_block: ($) =>
      prec.dynamic(
        300 * ELEMENT_PRECEDENCE,
        seq(
          alias($._include_block_directive, $.include_directive),
          optional($._whitespace1),
          choice($._newline, $._eof_or_newline),
        ),
      ),

    // A use alone on its line (C2-B-237); the scanner tests the shape first.
    _snippet_block: ($) =>
      prec.dynamic(
        300 * ELEMENT_PRECEDENCE,
        seq(
          alias($._snippet_block_use, $.snippet_use),
          optional($._whitespace1),
          choice($._newline, $._eof_or_newline),
        ),
      ),
    _snippet_block_use: ($) => snippetUse($, $._snippet_block_begin),
    snippet_use: ($) => snippetUse($, $._snippet_use_begin),
    snippet_name: (_) => /[A-Za-z0-9_][A-Za-z0-9_-]*/,

    // A leaf's marker is offered only after the scanner proves that its
    // matching label and glued attribute blocks fill one physical line.
    leaf_extension: ($) =>
      seq(
        alias($._leaf_extension_begin, $.leaf_extension_marker_begin),
        field("name", $.extension_name),
        "[",
        optional(field("label", alias($._extension_content, $.content))),
        alias($._extension_end, "]"),
        repeat(
          field("attribute", alias($._leaf_attribute, $.inline_attribute)),
        ),
        optional($._whitespace1),
        choice($._newline, $._eof_or_newline),
      ),
    extension_name: (_) => EXTENSION_NAME,
    _leaf_attribute: ($) =>
      seq(
        $._curly_bracket_span_begin,
        $._span_attribute_mark_begin,
        optional(attributeArgs($)),
        alias($._curly_bracket_span_end, "}"),
      ),

    // `{$name .c}{.d}: value` (C2-B-236). The scanner reads the line whole at
    // `{$`; the value is one line of inline content.
    snippet_definition: ($) =>
      seq(
        alias($._snippet_definition_begin, "{$"),
        field("name", $.snippet_name),
        field("args", attributeArgs($)),
        "}",
        repeat(seq("{", field("args", attributeArgs($)), "}")),
        alias($._snippet_value_begin, ":"),
        field("value", alias($._snippet_value, $.content)),
        $._block_close,
        optional($._eof_or_newline),
      ),
    _snippet_value: ($) => $._paragraph_content,

    // A heading ends at its newline and nothing folds into it (SINGLE-LINE
    // HEADINGS, carve#451): every following line, `#`-marked or not, begins
    // whatever block it begins. A marker with MORE `#` nests a new section, one
    // with the same or FEWER closes the open section(s) and opens a sibling.
    // (See carve grammar PART 2 and corpus 82-single-line-headings.)
    section: ($) =>
      seq(
        field("heading", $.heading),
        field(
          "content",
          alias(repeat($._block_with_section), $.section_content),
        ),
        $._block_close,
      ),

    // The external scanner allows for an arbitrary number of `#`. The heading
    // is one line: `_block_close` arrives at the newline.
    heading: ($) =>
      seq(
        field("marker", alias($._heading_begin, $.marker)),
        field("content", alias($._heading_content, $.content)),
        $._block_close,
        optional($._eof_or_newline),
      ),
    _heading_content: ($) => $._paragraph_content,

    // Carve has a crazy number of different list types
    // that we need to keep separate from each other.
    list: ($) =>
      prec.left(
        choice(
          $._list_dash,
          $._list_star,
          $._list_decimal_period,
          $._list_decimal_paren,
          $._list_decimal_parens,
          $._list_lower_alpha_period,
          $._list_lower_alpha_paren,
          $._list_lower_alpha_parens,
          $._list_upper_alpha_period,
          $._list_upper_alpha_paren,
          $._list_upper_alpha_parens,
          $._list_lower_roman_period,
          $._list_lower_roman_paren,
          $._list_lower_roman_parens,
          $._list_upper_roman_period,
          $._list_upper_roman_paren,
          $._list_upper_roman_parens,
        ),
      ),
    // A task box is a fact of its item, so boxed and plain items with one
    // bullet character are siblings in one list (C2-B-049).
    _list_dash: ($) =>
      seq(
        repeat1(
          alias(choice($._list_item_dash, $._list_item_task), $.list_item),
        ),
        $._block_close,
      ),
    _list_item_dash: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_dash),
        field("content", $.list_item_content),
      ),

    _list_star: ($) =>
      seq(
        repeat1(
          alias(choice($._list_item_star, $._list_item_task_star), $.list_item),
        ),
        $._block_close,
      ),
    _list_item_star: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_star),
        field("content", $.list_item_content),
      ),

    _list_item_task_star: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", alias($._list_marker_task_star, $.list_marker_task)),
        field("content", $.list_item_content),
      ),
    _list_marker_task_star: ($) =>
      seq(
        $._list_marker_task_star_begin,
        optional($._whitespace1),
        field("checkmark", choice($.checked, $.unchecked)),
        $._whitespace1,
      ),
    _list_item_task: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_task),
        field("content", $.list_item_content),
      ),
    list_marker_task: ($) =>
      seq(
        $._list_marker_task_begin,
        // The scanner commits `<bullet> ` and leaves any FURTHER spaces before
        // the checkbox to the grammar. `-   [ ] a` is a task item in every
        // engine, and requiring the checkbox to sit against the marker put an
        // ERROR inside this node (corpus 75-list-nesting-and-looseness-9).
        optional($._whitespace1),
        field("checkmark", choice($.checked, $.unchecked)),
        $._whitespace1,
      ),
    // A box after an ordered marker's required space (C2-B-046); the scanner
    // decides it, so `[` stays inline text everywhere else.
    _ordered_task_box: ($) =>
      seq(
        $._list_task_box,
        field("checkmark", choice($.checked, $.unchecked)),
        $._whitespace1,
      ),
    checked: (_) => seq("[", choice("x", "X"), "]"),
    // Unchecked task states per the spec's task_state rule: ` `, `_`, `-`,
    // `/`, `!`, `>`, `?` all render as an unchecked checkbox. The
    // grammar emits a single `unchecked` node for every form; the state
    // character stays recoverable from the node text for consumers that
    // want to distinguish them.
    unchecked: (_) => seq("[", choice(" ", "_", "-", "/", "!", ">", "?"), "]"),

    // A definition list is its own node, not a `list`: it renders `<dl>` and
    // its items are `<dt>`/`<dd>`, so a consumer that highlights or folds lists
    // wants to tell them apart. It holds TERMS (`:: t`) and DESCRIPTIONS
    // (`: d`, with one canonical separator space) as sibling items, because the language lets either stand alone:
    // a term with no description is a `<dl>` holding one `<dt>`, and a run of
    // terms shares the description that follows them (corpus
    // 25-definition-lists).
    definition_list: ($) =>
      seq(
        repeat1(
          alias(
            choice($._list_item_definition, $._list_item_description),
            $.list_item,
          ),
        ),
        $._block_close,
      ),
    _list_item_description: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_description),
        choice(
          $._list_continuation,
          seq(
            optional($._caption_host_line),
            field("definition", alias($._paragraph_content, $.definition)),
            choice($._eof_or_newline, $._close_paragraph),
          ),
          seq(
            choice($.heading, $._nonparagraph_block),
            // Unreachable since spec 548, under which a body keeps no line
            // below its column: the scanner no longer emits the token. Kept so
            // the external token list, and with it the parser's ABI, is
            // unchanged.
            optional(
              seq(
                $._lazy_description_fence,
                field("definition", alias($._paragraph_content, $.definition)),
                choice($._eof_or_newline, $._close_paragraph),
              ),
            ),
          ),
        ),
        // A description holds BLOCKS, not just the line it starts on: corpus
        // 25-definition-lists-2 continues one into a second paragraph, and a
        // `+` marker attaches a FLUSH-LEFT block the same way it does for a
        // bullet item (PART 9 §17), which is the second branch here.
        optional(
          repeat(
            choice(
              seq(
                optional($._block_quote_prefix),
                $._list_item_continuation,
                $._block_with_heading,
              ),
              $._list_continuation,
            ),
          ),
        ),
        $._list_item_end,
      ),
    _list_item_definition: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_definition),
        field("term", alias($._term_content, $.term)),
        choice($._eof_or_newline, $._close_paragraph),
        field(
          "definition",
          alias(
            optional(
              repeat(
                seq(
                  optional($._block_quote_prefix),
                  $._list_item_continuation,
                  $._block_with_heading,
                ),
              ),
            ),
            $.definition,
          ),
        ),
        $._list_item_end,
      ),

    _list_decimal_period: ($) =>
      seq(
        repeat1(alias($._list_item_decimal_period, $.list_item)),
        $._block_close,
      ),
    _list_item_decimal_period: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_decimal_period),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_decimal_paren: ($) =>
      seq(
        repeat1(alias($._list_item_decimal_paren, $.list_item)),
        $._block_close,
      ),
    _list_item_decimal_paren: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_decimal_paren),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_decimal_parens: ($) =>
      seq(
        repeat1(alias($._list_item_decimal_parens, $.list_item)),
        $._block_close,
      ),
    _list_item_decimal_parens: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_decimal_parens),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),

    _list_lower_alpha_period: ($) =>
      seq(
        repeat1(alias($._list_item_lower_alpha_period, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_alpha_period: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_alpha_period),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_lower_alpha_paren: ($) =>
      seq(
        repeat1(alias($._list_item_lower_alpha_paren, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_alpha_paren: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_alpha_paren),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_lower_alpha_parens: ($) =>
      seq(
        repeat1(alias($._list_item_lower_alpha_parens, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_alpha_parens: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_alpha_parens),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),

    _list_upper_alpha_period: ($) =>
      seq(
        repeat1(alias($._list_item_upper_alpha_period, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_alpha_period: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_alpha_period),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_upper_alpha_paren: ($) =>
      seq(
        repeat1(alias($._list_item_upper_alpha_paren, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_alpha_paren: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_alpha_paren),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_upper_alpha_parens: ($) =>
      seq(
        repeat1(alias($._list_item_upper_alpha_parens, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_alpha_parens: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_alpha_parens),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),

    _list_lower_roman_period: ($) =>
      seq(
        repeat1(alias($._list_item_lower_roman_period, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_roman_period: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_roman_period),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_lower_roman_paren: ($) =>
      seq(
        repeat1(alias($._list_item_lower_roman_paren, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_roman_paren: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_roman_paren),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_lower_roman_parens: ($) =>
      seq(
        repeat1(alias($._list_item_lower_roman_parens, $.list_item)),
        $._block_close,
      ),
    _list_item_lower_roman_parens: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_lower_roman_parens),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),

    _list_upper_roman_period: ($) =>
      seq(
        repeat1(alias($._list_item_upper_roman_period, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_roman_period: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_roman_period),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_upper_roman_paren: ($) =>
      seq(
        repeat1(alias($._list_item_upper_roman_paren, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_roman_paren: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_roman_paren),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),
    _list_upper_roman_parens: ($) =>
      seq(
        repeat1(alias($._list_item_upper_roman_parens, $.list_item)),
        $._block_close,
      ),
    _list_item_upper_roman_parens: ($) =>
      seq(
        optional($._block_quote_prefix),
        field("marker", $.list_marker_upper_roman_parens),
        optional($._ordered_task_box),
        field("content", $.list_item_content),
      ),

    list_item_content: ($) =>
      seq(
        choice(
          seq($._block_with_heading, $._indented_content_spacer),
          // The item may begin directly with a `+` continuation marker
          // (e.g. `- +`), giving an item whose only content is the attached
          // flush-left block (corpus 83-list-continuation-marker-3).
          $._checked_list_continuation,
        ),
        optional(
          repeat(
            choice(
              seq(
                optional($._block_quote_prefix),
                $._list_item_continuation,
                $._block_with_heading,
                $._indented_content_spacer,
              ),
              seq(
                alias($._quoted_list_item_continuation, $.block_quote_marker),
                $._checked_list_continuation,
              ),
              $._checked_list_continuation,
              seq($._block_quote_prefix, $._checked_list_continuation),
            ),
          ),
        ),
        optional($._plus_owner_check),
        $._list_item_end,
      ),
    _checked_list_continuation: ($) =>
      seq(
        choice(
          $._plus_owner_check,
          alias($._quoted_plus_owner_check, $.block_quote_marker),
        ),
        $._list_continuation,
      ),
    // A `+` continuation marker (PART 9 §17) plus the single flush-left block it
    // attaches to the enclosing list item (corpus 83-list-continuation-marker).
    // No `_indented_content_spacer` here: the attached block sits flush left, and
    // a zero-width spacer would force a terminator-less block (a table) to reduce
    // after its first row.
    _list_continuation: ($) =>
      choice(
        $._attached_list_continuation,
        alias($._empty_list_continuation_marker, $.list_continuation_marker),
      ),
    _attached_list_continuation: ($) =>
      seq(
        $.list_continuation_marker,
        repeat($.block_attribute),
        choice(
          $._block_with_heading,
          prec(
            2,
            seq(
              choice(
                alias($._block_quote_continuation, $.block_quote_marker),
                $._unhosted_block_quote_continuation,
              ),
              $.block_quote,
            ),
          ),
          seq($._block_quote_prefix, $.block_quote),
        ),
      ),

    table: ($) =>
      choice(
        prec.right(
          seq(
            $._table_regular_row,
            repeat(choice($._table_row, $._table_comment_unit)),
            optional($._table_list_end),
            optional($._newline),
            optional($.table_caption),
          ),
        ),
        prec.right(
          seq(
            codeBlock($, $._delimited_table_begin),
            optional($.table_caption),
          ),
        ),
      ),
    // A comment-only line is not seen by block structure, so it ends no table
    // (C2-B-137, C2-B-175); one below the last row is the table's (C2-A-086).
    _table_row: ($) =>
      seq(
        optional($._table_list_row_check),
        optional(
          repeat1(alias($._table_quote_continuation, $.block_quote_marker)),
        ),
        choice(
          $.table_header,
          $.table_separator,
          $.table_row,
          $.table_continuation_row,
        ),
      ),
    _table_comment_unit: ($) =>
      seq(optional($._table_list_row_check), $._table_comment),
    _table_comment: ($) =>
      seq(
        optional(
          repeat1(alias($._table_quote_continuation, $.block_quote_marker)),
        ),
        alias($._table_comment_line, $.comment_line),
      ),
    _table_regular_row: ($) =>
      seq(
        optional(
          repeat1(alias($._table_quote_continuation, $.block_quote_marker)),
        ),
        choice($.table_header, $.table_separator, $.table_row),
      ),
    table_continuation_row: ($) =>
      seq(
        alias($._table_continuation_row, "+"),
        repeat($._table_fragment),
        $._table_row_end_newline,
      ),
    table_header: ($) =>
      seq(
        alias($._table_header_begin, "|"),
        repeat($._table_cell),
        optional(field("attributes", $.table_row_attributes)),
        optional(alias($._table_row_comment, $.trailing_comment)),
        $._table_row_end_newline,
      ),
    table_separator: ($) =>
      seq(
        alias($._table_separator_begin, "|"),
        repeat($._table_cell_alignment),
        optional(field("attributes", $.table_row_attributes)),
        $._table_row_end_newline,
      ),
    table_row: ($) =>
      seq(
        alias($._table_row_begin, "|"),
        repeat($._table_cell),
        optional(field("attributes", $.table_row_attributes)),
        optional(alias($._table_row_comment, $.trailing_comment)),
        $._table_row_end_newline,
      ),
    // The attribute run behind a row's closing pipe, `| a |{.x}` (C2-B-167).
    table_row_attributes: ($) =>
      seq(
        alias($._table_row_attribute_begin, "{"),
        field("args", attributeArgs($)),
        "}",
        repeat(seq("{", field("args", attributeArgs($)), "}")),
      ),
    _table_cell: ($) =>
      choice(
        seq(
          alias($._table_cell_body, $.table_cell),
          alias($._table_cell_end, "|"),
        ),
        // A zero-width cell, `||`: a blank row is still a row.
        seq(
          alias($._empty_table_cell, $.table_cell),
          alias($._table_cell_end, "|"),
        ),
        alias($._table_escaped_cell_body, $.table_cell),
      ),
    // A continuation row's fragment reads no cell prefix (C2-B-185).
    _table_fragment: ($) =>
      choice(
        seq(alias($._cell_inline, $.table_cell), alias($._table_cell_end, "|")),
        seq(
          alias($._empty_table_cell, $.table_cell),
          alias($._table_cell_end, "|"),
        ),
        alias($._table_escaped_fragment, $.table_cell),
      ),
    _table_escaped_fragment: ($) =>
      seq($._cell_inline, alias($._table_escaped_cell_end, $.backslash_escape)),
    _table_escaped_cell_body: ($) =>
      seq(
        $._table_cell_body,
        alias($._table_escaped_cell_end, $.backslash_escape),
      ),
    // A cell carrying attributes may hold nothing else: `|{.x} |` is a one-cell
    // table whose cell is empty and classed, not a blank row. Spelled as a rule
    // rather than inline, because an `alias` over a `seq` renames each child
    // and the row then read one cell as two.
    _table_cell_body: ($) =>
      choice(seq($._cell_attribute, optional($._cell_inline)), $._cell_inline),
    // A cell's inline content: ordinary inline, except that a trailing comment
    // ends at the cell's pipe. See `_cell_trailing_comment`.
    //
    // `_table_row_continuation_seam` lets a ONE-CELL row's content continue
    // past its own closing `|` into a `+` continuation row's content, when an
    // inline span is open there: the reference joins the two before reading
    // inline markup, so `| a *b |` / `+ c* |` is one strong over `b c`
    // (tree-sitter-carve#320, #437). The scanner only emits it in that exact
    // shape, so a plain row's pipe still ends the cell as it always has.
    _cell_inline: ($) =>
      prec.left(
        repeat1(
          choice(
            $._cell_inline_element,
            $._newline_inline,
            $._whitespace1,
            $._table_continuation_seam,
          ),
        ),
      ),
    _cell_inline_element: ($) => inlineElement($, { cells: true }),

    // The seam's two markers: the one-cell row's own `|` and the `+` of the
    // line its content reads on into.
    _table_continuation_seam: ($) =>
      seq(
        alias($._table_row_continuation_seam, "|"),
        $._table_row_continuation_line,
        alias($._table_row_continuation_plus, "+"),
      ),

    // The cell's own attribute block. See `CELL_MARKER_RUN` above for why the
    // whole run, the markers and the padding space included, is one token.
    _cell_attribute: ($) =>
      choice(
        $.table_cell_attributes,
        alias(token.immediate(CELL_MARKER_RUN), $.table_cell_attributes),
      ),

    // The same run spelled as parts, taken where the scanner has already
    // matched the whole run from the token before the cell
    // (`_cell_marker_begin`), so the lexer never commits to a part alone.
    table_cell_attributes: ($) =>
      seq(
        $._cell_marker_begin,
        optional(token.immediate("=")),
        token.immediate("{"),
        choice(
          seq(
            $._cell_alignment,
            optional(seq(optional($._padding_spaces), $._cell_attribute_list)),
            optional($._padding_spaces),
          ),
          seq(
            optional($._padding_spaces),
            $._cell_attribute_list,
            optional($._padding_spaces),
          ),
        ),
        token.immediate("}"),
        token.immediate(" "),
      ),
    _cell_alignment: ($) =>
      alias(
        token.immediate(new RegExp(CELL_ALIGNMENT)),
        $.table_cell_alignment,
      ),
    _cell_attribute_list: ($) =>
      alias(token.immediate(new RegExp(CELL_ATTR_LIST)), $.args),

    _table_cell_alignment: ($) =>
      seq(
        // Note that alignment appearance is already checked in the external
        // scanner when `_table_separator_begin` is output.
        // Therefore this regex can be simplified.
        alias(token.immediate(/[^|]+/), $.table_cell_alignment),
        choice(
          alias($._table_cell_end, "|"),
          alias($._table_escaped_cell_end, $.backslash_escape),
        ),
      ),
    table_caption: ($) =>
      seq(
        field("marker", alias($._table_caption_begin, $.marker)),
        // Paragraph-like, as a standalone caption is (C2-B-148).
        field("content", alias($._caption_content, $.content)),
        $._eof_or_newline,
        choice($._table_caption_end, "\0"),
      ),

    footnote: ($) =>
      seq(
        $._footnote_mark_begin,
        $.footnote_marker_begin,
        // Spaces may stand in a definition's label (C2-B-082).
        field(
          "label",
          alias(token(/([^\]\[\\\r\n]|\\[^\r\n])+/), $.reference_label),
        ),
        alias("]:", $.footnote_marker_end),
        $._whitespace1,
        field("content", $.footnote_content),
      ),
    footnote_content: ($) =>
      seq(
        choice(
          seq($._block_with_heading, $._indented_content_spacer),
          $._attached_list_continuation,
        ),
        optional(
          repeat(
            choice(
              seq(
                optional($._block_quote_prefix),
                $._footnote_continuation,
                $._block_with_heading,
                $._indented_content_spacer,
              ),
              $._list_continuation,
            ),
          ),
        ),
        $._footnote_end,
      ),

    div: ($) =>
      seq(
        $._div_marker_begin,
        choice($._newline, $._eof_or_newline),
        field(
          "content",
          alias(
            repeat(
              choice(
                $._block_with_heading,
                // After an inner list ends, a marked fence can open in the
                // containing quoted div at a shallower column.
                prec.dynamic(
                  1,
                  seq(
                    $.list,
                    $._block_quote_continuation,
                    $._block_quote_prefix,
                    $.code_block,
                  ),
                ),
              ),
            ),
            $.content,
          ),
        ),
        optional($._block_quote_prefix),
        $._block_close,
        optional(
          seq(
            alias($._div_end, $.div_marker_end),
            choice($._newline, $._eof_or_newline),
          ),
        ),
      ),
    _div_marker_begin: ($) =>
      seq(
        alias($._div_begin, $.div_marker_begin),
        optional(
          choice(
            // THE FENCE-ADJACENT SEPARATOR IS NOT SPELLED HERE. The external
            // scanner owns it: `_div_begin` marks its token end PAST the
            // separator, so by the time any of these branches is reached the
            // whitespace is already inside `div_marker_begin` and a slot here
            // could never match. It used to be spelled `optional($._whitespace1)`
            // in all three branches; deleting it moved nothing across the tree-
            // sitter corpus, the block battery, 668 conformance documents, the
            // 2700-document no-error sweep or under-acceptance.
            //
            // It is deleted rather than narrowed because it also MISDESCRIBED
            // the rule. That slot is a MARKER SEPARATOR (grammar.ebnf PART 7,
            // MARKER SEPARATORS AND PADDING SLOTS) and takes a literal `space`,
            // while `_whitespace1` is `/[ \t]+/` and admits a tab - so it read
            // as permission for exactly the parse carve#886 settled against. A
            // narrowed token would have been just as dead and no more checkable.
            // `colon_fence_tail_opens_block` in `src/scanner.c` is the one place
            // that answers, for both the opener and the paragraph-closing peek.
            //
            // Line block: `::: |` (the separator space is required before the
            // bar, and enforced there).
            seq(
              field("line_block_marker", alias("|", $.line_block_marker)),
              optional(
                field(
                  "invalid_metadata",
                  alias($._container_invalid_metadata, $.invalid_metadata),
                ),
              ),
            ),
            // Fenced block quote: `::: >` (grammar.ebnf `quote_block_open =
            // colon_fence:open, space, ">"`, markup-carve/carve#1718). The
            // third member of the sigil family beside the bar and the
            // backslash, and modeled exactly as they are: the separator space
            // is required and the marker has to be the last thing on the line,
            // both enforced in `colon_fence_tail_opens_block`.
            //
            // The marker is NAMED for the reason the bar and the backslash are
            // (markup-carve/carve-grammars#311): the token that selects the
            // container is the construct's name, and without it a fenced quote
            // and a plain div differ only by the width of `div_marker_begin`,
            // which no query and no consumer can read.
            seq(
              field(
                "block_quote_fence_marker",
                alias(">", $.block_quote_fence_marker),
              ),
              optional(
                field(
                  "invalid_metadata",
                  alias($._container_invalid_metadata, $.invalid_metadata),
                ),
              ),
            ),
            // Local hard-break block: `::: \` (grammar.ebnf
            // `local_hard_break_block_open = colon_fence:open, space,
            // backslash`). The separator space is required and the backslash
            // has to be the last thing on the line; both are enforced in
            // `colon_fence_tail_opens_block`, the same place the bar's rule
            // lives.
            //
            // It is spelled here rather than left inside `div_marker_begin`
            // because the two type tokens are the same rule: `::: |` and
            // `::: \` each select a container the bare fence does not build,
            // and only one of them had a name. Without this branch a
            // `hardbreaks` div and a plain div differ only by the WIDTH of
            // `div_marker_begin`, which no query and no consumer can read - so
            // the construct was recognized and unnameable at once
            // (markup-carve/carve-grammars#311).
            seq(
              field(
                "local_hard_break_marker",
                alias("\\", $.local_hard_break_marker),
              ),
            ),
            // COMPOSITE FIGURE GROUP (PART 9 §4c): the fence, its separator,
            // the word `figure`, and no title or label. `figure` is RESERVED among
            // the `:::` kind words, so a BARE opener is one figure of ordered
            // panels rather than an admonition - while `::: figure "T"` and
            // `::: figure [g]` do NOT match that production and stay an
            // admonition of kind `figure`.
            //
            // The word therefore cannot decide the construct on its own, and
            // that is why the token comes from `src/scanner.c`: tree-sitter's
            // lexer chooses between two tokens before the parser has seen what
            // follows, and `admonition_type` below matches the same six
            // characters. `parse_figure_group_marker` reads the rest of the
            // line, which is the only place the answer is.
            //
            // Before this the construct had no name at all. The parse tree told
            // the two apart by which FIELDS the opener carried, so
            // `queries/highlights.scm` could paint it and nothing could NAME
            // it: a consumer asking for a composite figure - a fold, an
            // injection, a structural navigation - had nothing to ask for, and
            // the shared construct ledger recorded the row as a gap
            // (markup-carve/carve-grammars#284). This is the same move that
            // named the line block and the local hard-break block
            // (markup-carve/carve-grammars#311): the marker that SELECTS the
            // container is the construct's name.
            // Words or a brace block after the word are ignored (C2-B-122).
            seq(
              field(
                "figure_group_marker",
                alias($._figure_group_marker, $.figure_group_marker),
              ),
              optional(
                field(
                  "invalid_metadata",
                  alias($._container_invalid_metadata, $.invalid_metadata),
                ),
              ),
              openerAttributes($),
            ),
            // ADMONITION, with an optional quoted custom title and an optional
            // bracketed [label] (a grouping id; PART 9 §12).
            //
            // A name may be glued to the fence (`:::note`, C2-B-119). A
            // label, title or sigil needs a separating space.
            //
            // Titles and labels require spaces. Invalid metadata is retained as
            // one inert node; the kind and container body still parse (corpus 537).
            seq(
              field("type", $.admonition_type),
              choice(
                field(
                  "invalid_metadata",
                  alias($._container_invalid_metadata, $.invalid_metadata),
                ),
                field(
                  "invalid_metadata",
                  alias(token.immediate(/\[[^\r\n]*/), $.invalid_metadata),
                ),
                seq($._padding_spaces, $._div_title_rest),
                seq($._padding_spaces, $._div_label_rest),
                openerAttributes($),
              ),
            ),
            // An unclosed first label is further words (C2-B-119).
            field(
              "invalid_metadata",
              alias($._opener_label_prefix, $.invalid_metadata),
            ),
            // Bare [label] with no type word (a typeless tab member) follows
            // the fence's separator space.
            $._div_label_rest,
            $._div_title_rest,
            // C2-B-254: the attribute run may stand in place of the first part.
            field("attributes", $.opener_attributes),
            field(
              "invalid_metadata",
              alias(
                token.immediate(/[^A-Za-z0-9_\-\["\\|> \t\r\n][^\r\n]*/),
                $.invalid_metadata,
              ),
            ),
          ),
        ),
        // TRAILING WHITESPACE ON THE OPENER LINE, for every branch above.
        //
        // The scanner already accepts it - `colon_fence_tail_opens_block` runs
        // to `at_line_end` for the backslash form and
        // `colon_fence_tail_is_only_trailing_whitespace` for the bar - and
        // carve-js opens all four (`:::  |   `, `:::  \   `, `::: note   `,
        // `::: [L]  ` render as a line-block, a hardbreaks div, an admonition
        // and a labelled div). The grammar had nowhere to put those spaces, so
        // an opener the scanner had already committed to came back as an ERROR
        // node covering the rest of the document.
        //
        // It was invisible on the backslash form because `div_marker_begin`
        // swallowed the whole opener there; naming the marker is what exposed
        // it, and the fix belongs to all four branches rather than the one that
        // surfaced it. The bare fence needs no slot - the scanner's separator
        // loop has already consumed that line's whitespace before the branch is
        // reached.
        //
        // Spelled `_padding_spaces` rather than `_whitespace1` because the
        // title and label slots above already use it: two token rules matching
        // the same run at the same position is a LEXER ambiguity no parser
        // conflict declaration can settle, and with `_whitespace1` here the
        // lexer took this slot on `::: note "T"  ` and the title stopped
        // parsing. One token leaves the decision to the parser, which has the
        // lookahead it needs - a quote or a bracket opens a padding slot, a
        // line ending closes the opener.
        //
        // A run CARRYING A TAB is a second, disjoint token, because
        // `_padding_spaces` cannot hold one and a padding slot never takes one:
        // an admonition opener with a tab between the type word and its quoted
        // title keeps the block but reports the tail as invalid metadata in
        // 0.2 (C2-B-122). A whitespace run with a tab in it at this position
        // can only be trailing whitespace when the line ends - which the engine
        // accepts on all four openers, and which the backslash form used to
        // reach only because `div_marker_begin` swallowed the whole line.
        optional(choice($._padding_spaces, $._opener_trailing_tabs)),
      ),
    // THE COLON FENCE'S TYPE WORD IS AN ADMONITION TYPE, not a class.
    //
    // `admonition_open = colon_fence:open, space, admonition_type` and
    // `admonition_type = "note" | ... | identifier` (grammar.ebnf): ANY word
    // after the separator opens an admonition, the Tier-1 kinds and a Tier-2
    // custom one alike. A generic div is the opener with NO word at all
    // (`div_open = colon_fence:open, [[space], label]`), so there is no such
    // thing as a `:::` fence carrying a class - class, id and data-* attach
    // through a PRECEDING block-attribute line.
    //
    // It was spelled `class_name`, which is a real rule in this grammar and
    // implements a DIFFERENT construct: the `.foo` inside an attribute block.
    // So the admonition had no name of its own and the name it did carry
    // described something else - a row that reads as covered while being false
    // (markup-carve/carve-grammars#284). `class_name` stays, for the attribute
    // it is actually about.
    admonition_type: ($) => $._id,
    // `class_attribute = '.', explicit_identifier`: `.2024` is a class.
    class_name: ($) => $._explicit_identifier,
    // An admonition title is INLINE: `::: note "Install *now* via `npm`"`
    // renders the strong and the code span in the title paragraph.
    _div_title_rest: ($) =>
      choice(
        seq(
          field("title", $.div_title),
          choice(
            seq($._padding_spaces, $._div_label_rest),
            openerTail($, $._after_title_invalid),
          ),
        ),
        // A repeated title must leave a suffix. Prefer the normal inline
        // reading, with a bounded text alternative if marks cross the quote.
        seq(
          field("title", alias($._repeated_title, $.div_title)),
          field(
            "invalid_metadata",
            alias($._after_title_invalid, $.invalid_metadata),
          ),
        ),
      ),
    _literal_title_open: ($) => $._repeated_title_begin,
    _inline_title_open: ($) => $._repeated_title_begin,
    _repeated_title: ($) =>
      choice(
        prec.dynamic(
          1,
          seq(
            $._inline_title_open,
            '"',
            optional(alias($._title_inline_single_line, $.content)),
            '"',
          ),
        ),
        seq(
          $._literal_title_open,
          '"',
          optional(alias(token.immediate(/[^"\r\n]+/), $.content)),
          '"',
        ),
      ),
    _div_label_rest: ($) =>
      seq(
        field("label", $.code_block_label),
        openerTail($, $._after_label_invalid),
      ),
    div_title: ($) =>
      choice(
        seq('"', optional(alias($._title_inline_single_line, $.content)), '"'),
        seq("'", optional(alias($._inline_single_line, $.content)), "'"),
      ),

    _title_inline_single_line: ($) =>
      prec.left(repeat1(choice($._title_inline_element, $._whitespace1))),
    _title_inline_element: ($) => inlineElement($, { title: true }),
    // A title comment ends at its own quote, leaving the opener complete.
    _title_trailing_comment: (_) => token(seq(/[ \t]/, "%%", /[^"\r\n]*/)),

    code_block: ($) => codeBlock($, $._code_block_begin),
    // Info string (PART 9 §2): an optional language, then an optional
    // quoted "header", then an optional bracketed [label] -- in that order,
    // each whitespace-separated from the preceding token. The first token
    // may sit against the fence, so a bare header or label is also valid.
    // `code_fence_info = language_info, [space+, quoted_title],
    // Every form carries its own end of line, since a run of spaces is a
    // separator or trailing whitespace by what follows it.
    _code_block_opener_rest: ($) =>
      choice(
        $._code_block_opener_end,
        seq(
          field("language", $.language),
          choice(
            seq(
              field(
                "invalid_metadata",
                alias(token.immediate(/["\[][^\r\n]*/), $.invalid_metadata),
              ),
              $._code_block_opener_end,
            ),
            $._code_block_label_rest,
            seq(
              // `code_fence_info = language_info, [space+, quoted_title],
              // [space+, label]`: the two metadata slots take a RUN, and
              // still no tab.
              $._padding_spaces,
              field("header", $.code_block_header),
              $._after_code_title,
            ),
          ),
        ),
        seq(field("header", $.code_block_header), $._after_code_title),
        seq(
          field(
            "invalid_metadata",
            alias($._opener_label_prefix, $.invalid_metadata),
          ),
          choice($._newline, $._eof_or_newline),
        ),
        seq(field("label", $.code_block_label), $._after_code_label),
      ),
    _code_block_label_rest: ($) =>
      choice(
        $._code_block_opener_end,
        seq(
          $._padding_spaces,
          field("label", $.code_block_label),
          $._after_code_label,
        ),
      ),
    _after_code_title: ($) =>
      choice(
        seq(
          $._padding_spaces,
          field("label", $.code_block_label),
          $._after_code_label,
        ),
        seq(
          openerTail($, $._after_title_invalid),
          optional(choice($._padding_spaces, $._opener_trailing_tabs)),
          choice($._newline, $._eof_or_newline),
        ),
      ),
    _after_code_label: ($) =>
      seq(
        openerTail($, $._after_label_invalid),
        optional(choice($._padding_spaces, $._opener_trailing_tabs)),
        choice($._newline, $._eof_or_newline),
      ),
    _code_block_opener_end: ($) =>
      seq(
        // TRAILING WHITESPACE ON THE OPENER LINE, for every info-string shape.
        //
        // PART 2 drops trailing whitespace on a content line before the line is
        // read, so ```` ```js ```` and ```` ```js ```` with a trailing space are
        // the SAME opener - which is exactly the reading grammar.ebnf gives the
        // tab case (carve#1295: a tab with nothing after it "is trailing
        // whitespace on a content line, PART 2 drops it"). The scanner already
        // agrees: `code_fence_info_is_modeled` consumes the run after each
        // token and returns true at the line end, ahead of every spelling and
        // cardinality test.
        //
        // The GRAMMAR had nowhere to put those characters, so an opener the
        // scanner had already committed to came back as an ERROR node covering
        // the rest of the document, and the whole body went to inline parsing
        // as live prose. That is the `_div_marker_begin` defect one construct
        // over, and the same fix: the bare fence needs no slot because
        // `_whitespace` above already holds its run, and every opener that
        // carries an info string needs one.
        //
        // Spelled the same two disjoint tokens the colon fence uses.
        // `_padding_spaces` is already the metadata separator inside the info
        // string, so a run of spaces here is one token the parser resolves by
        // lookahead - a quote or a bracket opens a padding slot, a line ending
        // closes the opener - rather than a lexer ambiguity no conflict
        // declaration could settle. A run CARRYING A TAB is the second token:
        // a padding slot never takes a tab. A tabbed metadata tail is collected
        // as invalid metadata when it has further text.
        optional(
          field(
            "invalid_metadata",
            alias($._container_invalid_metadata, $.invalid_metadata),
          ),
        ),
        openerAttributes($),
        optional(choice($._padding_spaces, $._opener_trailing_tabs)),
        choice($._newline, $._eof_or_newline),
      ),
    _code_block_body: ($) =>
      seq(
        optional(field("code", $.code)),
        $._block_close,
        optional(
          // The reading that took the end marker wins. Both readings of the
          // quoted closer's `>` can parse to the end of the document, and
          // without this the one that left the fence unclosed was kept
          // whenever the quote ended after it.
          prec.dynamic(
            1,
            seq(
              // A closer inside a quote keeps its `>` markers as marker nodes;
              // the scanner decided at the newline that this line closes.
              optional($._block_quote_prefix),
              alias($._code_block_end, $.code_block_marker_end),
              // A closer may carry trailing whitespace: the scanner's own
              // closer test treats a whitespace-only tail as blank (#96), and
              // every engine closes `\u0060\u0060\u0060   ` as a fence.
              $._whitespace,
              choice($._newline, $._eof_or_newline),
            ),
          ),
        ),
      ),
    raw_block: ($) =>
      seq(
        alias($._code_block_begin, $.raw_block_marker_begin),
        // The same slot the code fence takes, in both its roles; the scanner
        // is the one that narrows it. See the note there.
        $._whitespace,
        field("info", $.raw_block_info),
        // The same trailing-whitespace slot the code fence takes, for the same
        // reason: `code_fence_info_is_modeled` accepts ```` ```=html ```` with a
        // trailing space or tab, and without a slot here that opener was an
        // ERROR and its body live prose. A raw fence takes no title or label,
        // so everything after the format lands here (C2-B-122).
        optional(
          field(
            "invalid_metadata",
            alias($._container_invalid_metadata, $.invalid_metadata),
          ),
        ),
        optional(choice($._padding_spaces, $._opener_trailing_tabs)),
        choice($._newline, $._eof_or_newline),
        field("content", optional(alias($.code, $.content))),
        $._block_close,
        optional(
          // The same quoted closer as `code_block`'s, preferred the same way.
          prec.dynamic(
            1,
            seq(
              optional($._block_quote_prefix),
              alias($._code_block_end, $.raw_block_marker_end),
              $._whitespace,
              choice($._newline, $._eof_or_newline),
            ),
          ),
        ),
      ),
    // ```=FORMAT (C2-B-116). The 0.1 spelling ```raw FORMAT is a code block.
    raw_block_info: ($) =>
      seq(
        field("marker", alias(token.immediate("="), $.language_marker)),
        field("language", alias($.raw_format, $.language)),
      ),

    // Excludes `"` and `[` so a glued header/label (```php"x", ```php[x]) is
    // not swallowed into the language token -- the info string then needs the
    // space the spec requires, and a glued form is invalid metadata.
    language: (_) => /[A-Za-z0-9_#+.\/-]+/,
    raw_format: (_) => /[A-Za-z][A-Za-z0-9_-]*/,
    // C2-B-117: opener labels are single-line text up to the first ].
    _opener_label_prefix: (_) =>
      seq("[", optional(token.immediate(/[^\]\r\n]+/))),
    code_block_label: ($) => seq($._opener_label_prefix, "]"),
    // Quoted "header" on a code fence opener (PART 9 §2). A single token so it
    // lexes cleanly right after the immediate inter-token whitespace.
    // Double-quoted only, matching the carve impls' code-fence header (the
    // `language` token excludes `"` and the external scanner gates on `"`).
    code_block_header: (_) => token(seq('"', /[^"\r\n]*/, '"')),
    // A BODY LINE MAY END AT THE INPUT. Spelled `_line`, whose terminator is
    // `_newline` alone, a fence whose last body line carries no terminator left
    // the block unfinished and the document in ERROR (#458). The line is split
    // here rather than given `_eof_or_newline` inside `_line`, because `_line`'s
    // run matches the empty string: a nullable alternative in this repeat is a
    // token the parser can take forever at the end of input. A non-empty run
    // carries the alternative; a blank body line keeps its real newline.
    code: ($) =>
      prec.left(
        repeat1(
          seq(
            optional($._block_quote_prefix),
            choice(
              seq(/[^\r\n]+/, choice($._newline, $._eof_or_newline)),
              $._newline,
            ),
          ),
        ),
      ),
    _line: ($) => seq(/[^\r\n]*/, $._newline),

    thematic_break: ($) =>
      seq(
        choice(
          $._thematic_break_star,
          // The underscore spelling needs no external token: unlike `-` and
          // `*`, `_` is not a list marker, so there is nothing for the scanner
          // to disambiguate against. It was simply missing - and a line of
          // underscores has an obvious fallback (a paragraph), so the corpus
          // conformance run, which fails only on ERROR and MISSING nodes, saw
          // nothing wrong with `___`.
        ),
        choice($._newline, $._eof_or_newline),
      ),
    _thematic_break_underscore: (_) => token(prec(2, /_{3,}[ \t]*/)),

    block_quote: ($) =>
      seq(
        alias($._block_quote_begin, $.block_quote_marker),
        // A quote whose marker line carries nothing, and which nothing
        // continues, is an EMPTY quote: `blockquote = blockquote_line, {...}`
        // and `blockquote_line = '>', (newline | ...)` in the spec's
        // grammar.ebnf both admit the bare marker on its own, and every engine
        // renders `>` at end of input as an empty <blockquote> (#96).
        optional(
          choice(
            field("content", alias($._block_quote_content, $.content)),
            // An empty quote may carry FURTHER content-less marker lines:
            // `blockquote = blockquote_line, {blockquote_line | ...}` repeats
            // the bare line, so `>` / `>` is one empty quote, not two. Without
            // this arm the second marker had nowhere to attach - the
            // continuations inside `_block_quote_content` sit behind a first
            // real block - so it errored, or folded into a paragraph that
            // swallowed whatever followed the quote (#126).
            $._block_quote_prefix,
          ),
        ),
        $._block_close,
      ),
    _block_quote_content: ($) =>
      seq(
        choice(
          $.heading,
          $._block_element,
          seq($.list_continuation_marker, choice($.heading, $._block_element)),
        ),
        repeat(
          choice(
            seq(
              $._block_quote_prefix,
              optional(
                choice(
                  seq(optional($._whitespace1), $.heading),
                  $._block_element,
                ),
              ),
            ),
            // A comment-only line closes no quote, marked or not (C2-B-137).
            $.comment_line,
            // A `+` continuation marker can attach a block after a surviving
            // outer quote prefix.
            seq(
              $.list_continuation_marker,
              choice($.heading, $._block_element),
            ),
            prec(
              2,
              seq(
                $.list_continuation_marker,
                choice(
                  alias($._block_quote_continuation, $.block_quote_marker),
                  $._unhosted_block_quote_continuation,
                ),
                $.block_quote,
              ),
            ),
            seq(
              $.list_continuation_marker,
              $._block_quote_prefix,
              $.block_quote,
            ),
            prec(
              1,
              seq(
                $.list_continuation_marker,
                alias($._attached_quote_prefix, $.block_quote_marker),
                optional($._whitespace1),
                choice($.heading, $._block_element),
              ),
            ),
            alias(
              $._empty_list_continuation_marker,
              $.list_continuation_marker,
            ),
          ),
        ),
      ),
    _block_quote_prefix: ($) =>
      prec.left(
        repeat1(
          prec.left(alias($._block_quote_continuation, $.block_quote_marker)),
        ),
      ),

    // BLOCK MATH OUTRANKS THE INLINE VERBATIM IT SHARES ITS BACKTICKS WITH.
    // Both readings of `$$`a`` survive to the end of the document, and dynamic
    // precedence sums per branch, so the paragraph one won on its verbatim
    // alone wherever a blank line let it - a display equation then read as a
    // paragraph holding a code span, and its caption attached to that.
    block_math: ($) =>
      prec.dynamic(
        2 * ELEMENT_PRECEDENCE,
        seq(
          optional($._caption_host_line),
          field("math_marker", alias("$$", $.math_marker)),
          field("begin_marker", alias($._verbatim_begin, $.math_marker_begin)),
          field("content", alias($._verbatim_body, $.content)),
          field("end_marker", alias($._verbatim_end, $.math_marker_end)),
          $._newline,
        ),
      ),

    link_reference_definition: ($) =>
      seq(
        $._link_ref_def_mark_begin,
        "[",
        // `reference_definition = '[', reference_label, ']', ...` and
        // `reference_label = (character - ']' - '@'), {character - ']'}`
        // (resources/grammar.ebnf): a CHARACTER RUN that ends at the FIRST
        // `]`, with no escape and no verbatim exception, so `[*bold*]: /x`
        // defines a label spelled `*bold*` and builds no emphasis on a line
        // that renders nothing. `scan_ref_def` in `src/scanner.c` reads the
        // same run; where the two disagreed about where the label ends, the
        // line came back as an ERROR. `[@key]:` is a link definition too: a
        // citation has no core form (C2-B-083, C2-I-101).
        // A backslash escapes the next character, a `]` included (C2-I-076).
        field(
          "label",
          alias(
            token(/([^\]\\\r\n]|\\[^\r\n])([^\]\\\r\n]|\\[^\r\n])*/),
            $.link_label,
          ),
        ),
        $._link_ref_def_label_end,
        "]",
        ":",
        // ANCHORED AT END OF LINE, and every slot on it takes ONE space.
        // `reference_definition = '[', reference_label, ']', ':', space,
        // link_destination, [link_title], [space, attributes], newline`
        // (grammar.ebnf; carve#911 anchored it, carve#912 pinned the
        // cardinality). What follows the modeled tokens does not get dropped -
        // it makes the production FAIL, and the line is an ordinary paragraph.
        //
        // There used to be an `ignored_text` slot here that swallowed the tail
        // "so the definition still parses without ERROR". That is the outcome
        // PART 7 names as the one to avoid: with the tail eating anything, a
        // title or attribute slot that REJECTED its separator had its metadata
        // quietly dropped instead of falling back to prose, so `[a]: /u zzz`
        // and `[a]: /u` + TAB + `{.c}` built a definition that renders nothing
        // over source text the fixture still shows. Six recorded invisible
        // over-acceptances.
        choice(
          seq(
            // The separator after `]:` is a space and then a free run: `[a]:`
            // plus two spaces plus `/u` is a definition, and so is `[a]:` plus
            // a space and a TAB. A nonempty destination requires a space
            // before it (tree-sitter-carve#83).
            $._whitespace1,
            field("destination", $.link_destination),
            // `_whitespace1` rather than a one-space token, for the reason the
            // code fence's opener slot carries: the same characters are also
            // TRAILING whitespace, and a token cannot tell the two apart
            // without lookahead. Spelling the separator here made `[a]: /u`
            // with ONE trailing space an ERROR. `ref_def_tail_is_modeled` in
            // `src/scanner.c` is what applies the cardinality, and it is the
            // only place that can, because refusing has to leave the line as
            // prose.
            choice(
              seq(optional($._whitespace1), $._link_line_end),
              // C2-B-083: the indented lines below hold the part of the tail
              // this line left out. The scanner offers each token only where
              // the line below holds exactly that part.
              seq(
                optional($._whitespace1),
                $._link_tail_continuation,
                $._link_tail_line,
              ),
              seq($._whitespace1, $._link_title_and_rest),
              seq($._whitespace1, $._link_attributes_line_end),
            ),
          ),
          // The line ENDING is `whitespace` - space and tab both - the same
          // terminal `blank_line` takes (PART 1; carve#890), so `[a]: /u` +
          // TAB is still a definition. A bare line is an empty definition;
          // trailing ASCII pad is allowed.
          seq(optional($._whitespace1), $._link_line_end),
        ),
      ),
    // C2-I-067: a no-break space is part of the destination.
    link_destination: (_) => /[^ \t\r\n]+/,

    // A backslash escapes the next character inside a title, so
    // `"a\"b\"c"` is one title (corpus 34-reference-link-7).
    link_title: (_) =>
      choice(
        seq('"', /(?:[^"\\\r\n]|\\[^\r\n])*/, '"'),
        seq("'", /(?:[^'\\\r\n]|\\[^\r\n])*/, "'"),
      ),

    _link_line_end: ($) => choice($._newline, $._eof_or_newline),
    _link_reference_attributes: ($) =>
      alias(token(prec(-1, /\{[^\r\n}]*\}/)), $.link_reference_attributes),
    _link_attributes_line_end: ($) =>
      seq(
        $._link_reference_attributes,
        optional($._whitespace1),
        $._link_line_end,
      ),
    // A title, then the line end, an attribute block on this line, or an
    // attribute block on the line below.
    _link_title_and_rest: ($) =>
      seq(
        field("title", $.link_title),
        choice(
          seq(optional($._whitespace1), $._link_line_end),
          seq(
            optional($._whitespace1),
            $._link_attribute_continuation,
            $._whitespace1,
            $._link_attributes_line_end,
          ),
          seq($._whitespace1, $._link_attributes_line_end),
        ),
      ),
    _link_tail_line: ($) =>
      seq(
        $._whitespace1,
        choice($._link_title_and_rest, $._link_attributes_line_end),
      ),

    // carve-php caption block: `^ caption text` on its own line.
    //
    // In carve-php this is semantically a caption for the immediately
    // preceding image / table / blockquote. Tree-sitter has no lookback for
    // that context, so we recognize `^ TEXT` at block-line start regardless
    // of what precedes; the renderer (carve-php) decides whether to associate
    // it with a sibling block. Worst case for editors: a stray `^ foo` away
    // from a target block gets caption-style coloring without being a
    // real caption.
    //
    // v1 limitation: requires a blank line above the caption for highlight
    // recognition (so it starts a new block rather than continuing the
    // previous paragraph). carve-php itself renders both forms correctly;
    // a future fork commit can route this through the external scanner to
    // make `^ ` at line start always terminate paragraph continuation.
    //
    // Table captions remain handled by the existing table_caption rule via
    // the external scanner — this caption block is the standalone form.
    // A CAPTION'S MARKER SEPARATOR IS A RUN, AND NONE OF IT IS CONTENT
    // (carve#1583). `caption = '^', space+, inline_content, newline`, so every
    // ASCII space after the caret is separator and the first character that is
    // not one begins the caption: `^` + three spaces + `cap` captions `cap`,
    // not `<SP><SP>cap`. `space = ' '`, so a TAB is content - `^<SP><TAB>cap`
    // keeps the tab, and `^<TAB>cap` opens no caption at all.
    //
    // The marker is EXTERNAL because MARKER REQUIRES CONTENT (PART 2) applies
    // after the run as well: a caret, its separator and nothing but whitespace
    // opens no caption and the line is ordinary paragraph text. An internal
    // token cannot express that - it is chosen by longest match, so once `^`
    // and the run are taken there is no lexing left that reads the caret as
    // text, and a content pattern that then refuses only turns one ERROR into
    // two (measured, tree-sitter-carve#257). The scanner refuses BEFORE
    // anything is committed, which is the same reason `_inline_note_begin` is
    // external.
    caption: ($) =>
      seq(
        // The markers a block taking only one of them leaves behind.
        optional($._block_quote_prefix),
        alias($._caption_begin, $.caption_marker),
        // A caption's content is INLINE: its text renders as a figure caption,
        // so `^ See #data` carries the tag and `^ a *# x* b` the strong.
        // Paragraph-like: the text takes lazy lines (C2-B-148).
        field("content", alias($._caption_content, $.caption_content)),
        $._eof_or_newline,
        optional($._close_paragraph),
      ),
    _caption_content: ($) =>
      seq(
        $._inline,
        repeat(
          seq($._newline_inline, optional($._block_quote_prefix), $._inline),
        ),
      ),

    // THE TERMINATOR IS THE SCANNER'S. `consume_line_end` is where `col_base`
    // - the column tree-sitter believes the current line starts at, see
    // `scanner.c` - is maintained, and a token that swallows its own line
    // ending never reaches it. After a comment line ended by a LONE '\r' the
    // base was stale and an indented construct on the next line was misread,
    // which is what nine of the lone-CR documents on #341 came down to.
    // No token precedence: lexical precedence outranks match length, so a
    // prec here cut `%% #region a b` short of the longer comment line
    // (C2-B-217). On an equal match the earlier rule, this one, wins.
    region_marker: ($) =>
      seq(
        token(
          seq(
            /[ \t]*/,
            "%%",
            /[ \t]*/,
            choice(
              seq("#region", /[ \t]+/, /[A-Za-z_][A-Za-z0-9_-]*/),
              seq(
                "#endregion",
                optional(seq(/[ \t]+/, /[A-Za-z_][A-Za-z0-9_-]*/)),
              ),
            ),
            /[ \t]*/,
          ),
        ),
        choice($._newline, $._eof_or_newline),
      ),

    // A third `%` opens a comment block (C2-B-108), never a comment line.
    comment_line: ($) =>
      seq(
        token(seq(/[ \t]*/, "%%", optional(seq(/[^%\r\n]/, /[^\r\n]*/)))),
        choice($._newline, $._eof_or_newline),
      ),

    // Carve fenced comment block.
    // semantics — opener is N `%` (N >= 3), closer is a run of EXACTLY N `%`,
    // body may contain shorter `%`-runs as content (including pure `%%%`
    // lines as content inside a `%%%%` block).
    //
    // BOTH fence lines are a delimiter plus an INSIGNIFICANT TAIL (spec PART 9
    // section 28): only the leading run of `%` is structural, so `%%% TODO`
    // opens and `%%% end` closes. The opener already allowed a tail; the closer
    // did not, so ` end` used to fall out of the block and parse as a paragraph.
    //
    // The closer tail is written as "optionally, a non-% character then the
    // rest of the line" rather than as a negative lookahead, which this regex
    // subset does not have.
    //
    // A body line may carry a run of FEWER `%` than the fence or MORE of them,
    // just never exactly the fence width - that is what "the closer matches on
    // exact length" means from the body's side. Spelling only the "fewer" half,
    // as this rule first did, left a longer run unmatchable: the token could
    // not cover a `%%%%` line inside a `%%%` block, so the block closed on the
    // line's first three percent signs and the fourth fell out as a paragraph
    // (issue #28). Stating both halves removes the need for an end-of-input
    // anchor, which a `token()` regex cannot express anyway.
    //
    // Tree-sitter regex has no backreferences, so we encode each supported
    // fence length as a separate alternative. The lexer picks the longest
    // match overall, so an outer `%%%%` wins over an inner `%%%` close-
    // attempt. Lengths 3–6 cover real usage.
    //
    // Body line pattern for length N: optional indent, then up to N-1
    // leading `%`s, optionally followed by non-`%` content. Blank lines
    // also allowed.
    // A `%%%` comment fence. The SCANNER reads its body line by line and
    // decides where it ends, so this rule is three plain tokens with no
    // ambiguity to resolve.
    //
    // It used to be one multi-line `token()` regex, which cannot survive a
    // block quote: an internal token consumes its own text, so it would eat the
    // `> ` prefixes and the scanner would never see those lines - its per-line
    // bookkeeping went stale and the quote parsed as ERROR from the fence
    // onward (#45). Modelling the body as `optional(block_quote_prefix) line`,
    // the way a code block's is, does not work either: after the prefix token
    // the parser is committed to a content line and the closer is never
    // offered, so the fence ran to the end of the document.
    fenced_comment_block: ($) =>
      seq(
        alias($._comment_fence_begin, $.comment_fence_marker_begin),
        optional(field("info", alias(/[^\r\n]+/, $.comment_fence_info))),
        choice($._newline, $._eof_or_newline),
        optional(field("content", alias($._comment_fence_content, $.content))),
        $._block_close,
        optional(
          seq(
            alias($._comment_fence_end, $.comment_fence_marker_end),
            $._eof_or_newline,
          ),
        ),
      ),

    // The marker carries its own separator SPACE. The spec requires U+0020
    // after `]:` for all three definition markers and names carve-rs as the
    // reference: `*[HTML]:<TAB>Hyper` is an ordinary paragraph, not a
    // definition (corpus 137-abbreviation-definition-separator-must-be-a-space).
    //
    // The space has to be inside the TOKEN rather than a separate one after it.
    // A separate space-first token still lets `token(seq("*[", ..., "]:"))`
    // match and commit, and the rule then fails with an ERROR node instead of
    // falling back to a paragraph. Folding it in means the marker simply does
    // not tokenize without it, and the line stays prose (tree-sitter-carve#83).
    abbreviation_definition: ($) =>
      seq(
        // `abbreviation_term = (letter | digit)+`, and `letter` is enumerated
        // ASCII in the spec. `[^\]]+` accepted `*[e.g.]:` and `*[ß]:`, which
        // stay paragraph text in every engine - and a definition renders
        // NOTHING, so this highlighted a line as one that disappears from the
        // rendered document when it does not (carve#791).
        alias($._abbreviation_head, $.abbreviation_marker),
        optional($._whitespace1),
        field(
          "expansion",
          alias($._abbreviation_expansion, $.abbreviation_expansion),
        ),
        // A definition may be the document's last line with nothing after it.
        // The pinned CLI completes that reading on its own, so the site looks
        // inert through it; the node binding inserts `(MISSING _newline)`
        // instead, which is what a consumer of the package sees (#458).
        choice($._newline, $._eof_or_newline),
      ),

    // C2-B-084: every indented text line directly below continues the
    // expansion; the scanner decides which lines are text lines.
    _abbreviation_expansion: ($) =>
      seq(
        /[^ \t\r\n][^\r\n]*/,
        repeat(
          seq(
            $._abbreviation_continuation,
            $._whitespace1,
            /[^ \t\r\n][^\r\n]*/,
          ),
        ),
      ),

    _abbreviation_head: (_) => token(seq("*[", /[A-Za-z0-9]+/, "]: ")),
    // The expansion is not empty (C2-B-084). The marker token has already
    // committed by the line end, so a blank expansion closes as a paragraph
    // here instead of an ERROR.
    _blank_abbreviation_line: ($) =>
      seq(
        $._abbreviation_head,
        optional($._whitespace1),
        choice($._newline, $._eof_or_newline),
      ),

    // Callout list block (§10 / Tier-2 extension).
    //
    // A run of lines each starting with `<N> ` (one or more digits, then a
    // space, then prose). Each item self-terminates with its own newline, so the
    // list is just a `repeat1` of items: it ends naturally as soon as the next
    // line is not a `<N> ` token (a plain prose line, a list marker, EOF, ...),
    // and that following line is then parsed as its own block. (An earlier shape
    // that consumed a shared `_newline_inline` between items errored when a
    // non-callout line followed the last item, because the scanner offered the
    // paragraph-continuation newline and the rule then demanded another item.)
    callout_list: ($) => prec.right(repeat1($.callout_list_item)),
    callout_list_item: ($) =>
      seq(
        alias(token(seq("<", /[0-9]+/, ">", " ", /[^\r\n]+/)), $.content),
        $._eof_or_newline,
      ),

    block_attribute: ($) =>
      seq(
        alias($._block_attribute_begin, "{"),
        field(
          "args",
          alias(
            repeat(
              choice(
                $.class,
                $.identifier,
                $.key_value,
                $.language_attribute,
                // carve-php Boolean Attribute Shorthand: a bare key like
                // `{reversed}` is equivalent to `{reversed=reversed}` /
                // `{reversed=true}`. Must come after key_value in the
                // grammar's resolution order so `flag=value` still picks
                // key_value (the parser looks ahead for `=`).
                $.boolean_attribute,
                $._whitespace1,
                // A wrapped attribute repeats an enclosing quote's markers
                // before its next attribute item. The markers are structure,
                // not part of the attribute payload.
                seq($._newline, optional($._block_quote_prefix)),
              ),
            ),
            $.args,
          ),
        ),
        "}",
        // Adjacent blocks on one line merge, so the line may carry a run of
        // them (corpus 114-adjacent-attribute-blocks-on-one-line-merge).
        repeat(seq("{", field("args", attributeArgs($)), "}")),
        choice($._newline, $._eof_or_newline),
      ),
    // The attribute run at the end of a fence or div opener (C2-B-254); it
    // merges behind the attribute lines above the block (C2-B-255).
    opener_attributes: ($) =>
      seq(
        alias($._opener_attribute_begin, "{"),
        field("args", attributeArgs($)),
        "}",
        repeat(seq("{", field("args", attributeArgs($)), "}")),
      ),
    class: ($) => seq(".", alias($.class_name, "class")),
    // `id_attribute = '#', explicit_identifier` (resources/grammar.ebnf), so a
    // colon or a dot is no part of it and `{#a:b}` is not an attribute block.
    identifier: (_) =>
      token(seq("#", token.immediate(/[A-Za-z0-9_][A-Za-z0-9_-]*/))),
    key_value: ($) => seq(field("key", $.key), "=", field("value", $.value)),
    boolean_attribute: ($) => $.key,
    key: ($) => $._id_no_digit_start,
    value: (_) =>
      choice(
        // Double-quoted: allow escaped quotes (`\"`) and any other char,
        // including braces (`"{y}"`).
        seq('"', /([^"\\\r\n]|\\[^\r\n])*/, '"'),
        // Single-quoted: same, with `'` as the delimiter.
        seq("'", /([^'\\\r\n]|\\[^\r\n])*/, "'"),
        // Unquoted: PART 8 defines this as an EXCLUSION class, not a
        // whitelist. Only what would end or restructure the block is
        // barred, so `widths=33.3,66.7`, `xml:lang` and `v1.2` need no
        // quoting. `\w+` rejected all three and the line fell back to a
        // paragraph with no ERROR.
        /[^}|"'\\ \t\r\n]+/,
      ),

    // Paragraphs are a bit special parsing wise as it's the "fallback"
    // block, where everything that doesn't fit will go.
    // There's no "start" token and they're not tracked by the external scanner.
    //
    // Instead they're ended by either a blankline or by an explicit
    // `_close_paragraph` token (by for instance div markers).
    //
    // Lines inside paragraphs are handled by the `_newline_inline` token
    // that's a newline character only valid inside an `_inline` context.
    // When the `newline_inline` token is no longer valid, the `_newline`
    // token can be emitted which closes the paragraph content.
    _paragraph: ($) =>
      seq(
        // Zero-width, and only ever present where the scanner declined a
        // container opener - it hands the run back so this paragraph can take
        // it. Produces no node.
        optional($._not_a_container_opener),
        // A host line nested in quotes comes after all of its markers.
        optional(seq(optional($._block_quote_prefix), $._caption_host_line)),
        alias($._paragraph_content, $.paragraph),
        // Blankline is split out from paragraph to enable textobject
        // to not select newline up to following text.
        choice($._eof_or_newline, $._close_paragraph),
      ),
    _term_content: ($) =>
      seq(
        optional($._block_quote_prefix),
        // A term may be only a line comment (C2-I-024).
        choice($._inline, alias($._label_start_comment, $.trailing_comment)),
        repeat(
          seq(
            $._newline_inline,
            optional($._block_quote_prefix),
            choice($._inline, alias($._term_comment, $.fenced_comment_block)),
          ),
        ),
        $._eof_or_newline,
      ),

    _paragraph_content: ($) =>
      // Newlines inside inline blocks should be of the `_newline_inline` type.
      seq(
        optional($._block_quote_prefix),
        $._inline,
        repeat(
          seq($._newline_inline, optional($._block_quote_prefix), $._inline),
        ),
        // Last newline can be of the normal variant to signal the end of the paragraph.
        $._eof_or_newline,
      ),

    _whitespace: (_) => token.immediate(/[ \t]*/),
    // The scanner hands a space over as `_mid_line_space` to note that its
    // line has passed its start (#669).
    _whitespace1: ($) =>
      choice($._space_run, token.immediate(/[ \t]+/), $._mid_line_space),
    // A run of spaces alone, for the slots that take no tab (C2-B-201). Plain
    // whitespace takes it too, so where a slot and text both stay open the
    // lexer's pick of this token leaves the text reading alive.
    _space_run: (_) => token.immediate(/ +/),

    // A SLOT SPELLED `space`, in its two cardinalities. grammar.ebnf PART 7
    // (MARKER SEPARATORS AND PADDING SLOTS) spells every separator and every
    // padding slot with the literal space terminal; a tab is syntax only in a
    // line's leading indentation run, and each of these slots sits after the
    // first non-whitespace character of its line. `_whitespace`/`_whitespace1`
    // stay for the places that really do take both spellings - trailing
    // whitespace, and inline text.
    //
    // Kept distinct from the scanner's own answer rather than duplicating it:
    // `code_fence_info_is_modeled` in `src/scanner.c` decides whether the fence
    // OPENS at all, because a slot that rejects its separator has to leave the
    // line as prose, and a grammar rule can only fail into an ERROR. These
    // tokens are the same rule at the SHAPE level, so the two spellings agree
    // instead of the looser one silently authorizing what the scanner declines.
    _padding_spaces: (_) => token.immediate(/ +/),

    // Trailing whitespace on a container opener line that CONTAINS a tab; see
    // the slot in `_div_marker_begin`. Disjoint from `_padding_spaces` on
    // purpose - two tokens matching the same run at the same position is a
    // lexer ambiguity, and this one matches nothing `_padding_spaces` does.
    _opener_trailing_tabs: (_) => token.immediate(/[ \t]*\t[ \t]*/),

    // `_table_row_continuation_seam_in_element` is the SAME seam as
    // `_cell_inline`'s, offered here as its own terminal: an element
    // (strong, a span, a link, ...) opened inside a ONE-CELL row's content
    // builds its OWN content through this production, and the seam has to
    // be reachable from wherever that element's content is read, or the
    // element can never close on the far side of the boundary. It cannot
    // reuse `_cell_inline`'s own symbol - see the externals list entry for
    // why (tree-sitter-carve#437). The scanner only ever emits either one
    // inside a matching table row, so both are a no-op everywhere else.
    _inline: ($) =>
      prec.left(
        repeat1(
          choice(
            $._inline_element,
            $._newline_inline,
            $._whitespace1,
            $._table_continuation_seam,
            // A comment-only line inside a line block, with the line end
            // before it.
            alias($._verbatim_comment_line, $.comment_line),
            $._erased_line,
          ),
        ),
      ),

    // A maximal operator token cannot consume a braced span's closing mark.
    // Keep that token on ordinary inline text and let the existing scanner
    // split runs at the closer inside these spans.
    _braced_inline: ($) =>
      prec.left(
        repeat1(
          choice(
            $._braced_inline_element,
            $._newline_inline,
            $._whitespace1,
            $._table_continuation_seam,
            alias($._verbatim_comment_line, $.comment_line),
            $._erased_line,
          ),
        ),
      ),

    // A comment or one-line definition between two lines of a paragraph is
    // erased and supplies no boundary (PART 0 CARVE-P0-011), so the paragraph
    // holds it. The scanner announces it with its own line end and reads the
    // line as one token, which keeps the definition's own tokens out of inline
    // lexing.
    _erased_line: ($) =>
      seq(
        $._erased_line_newline,
        optional($._block_quote_prefix),
        optional($._whitespace1),
        choice(
          alias($._verbatim_comment_line, $.comment_line),
          alias($._erased_link_definition, $.link_reference_definition),
          alias($._erased_abbreviation_definition, $.abbreviation_definition),
        ),
      ),

    _inline_single_line: ($) =>
      prec.left(repeat1(choice($._inline_element, $._whitespace1))),

    _inline_without_trailing_space: ($) =>
      seq(
        prec.left(
          repeat(
            choice(
              $._inline_element,
              $._newline_inline,
              $._whitespace1,
              $._table_continuation_seam,
              $._erased_line,
            ),
          ),
        ),
        $._inline_element,
      ),

    // A braced span may hold only whitespace (`{* *}` is `<strong> </strong>`);
    // a bare one cannot open on whitespace, so the alternative is unreachable
    // there. An EMPTY pair stays literal text (`_empty_braced_pair`).
    _braced_span_content: ($) =>
      repeat1(
        choice(
          $._inline_element,
          $._newline_inline,
          $._whitespace1,
          $._table_continuation_seam,
          $._erased_line,
        ),
      ),

    _inline_element: ($) => inlineElement($, {}),

    _braced_inline_element: ($) => inlineElement($, { braced: true }),

    _note_inline_element: ($) => inlineElement($, { notes: false }),

    // A note's content: ordinary inline, minus what a note may not contain.
    _note_inline: ($) =>
      prec.left(
        repeat1(
          choice($._note_inline_element, $._newline_inline, $._whitespace1),
        ),
      ),

    _inline_line: ($) => seq($._inline, $._eof_or_newline),

    _smart_punctuation: ($) =>
      choice($.quotation_marks, $.ellipsis, $.em_dash, $.en_dash),
    // Keep an operator's maximal run as one node. The highlight query can
    // then color only the exact C2-I-115 arrows and C2-I-117 signs; a lexer
    // token for each spelling would split a longer run into a false arrow.
    operator_run: (_) => token(prec(10, /(?:-+[<>=!][-<>=!]*|[<>=!][-<>=!]+)/)),
    // It would be nice to be able to mark bare " and ', but then we'd have to be smarter
    // so we don't mark the ' in `it's`. Not sure if we can do that in a correct way.
    // Carve has no Djot `{"` / `"}` forms: `{"hi"}` renders the braces as text.
    quotation_marks: (_) => token(choice('\\"', "\\'")),
    ellipsis: (_) => "...",
    // Inside a braced delete the `-` right before `}` belongs to the closer, and
    // longest-match would eat it: `{---}` is a delete over `-`, `{----}` one
    // over an en dash. There the scanner splits the run itself.
    em_dash: ($) => choice("---", $._em_dash_in_delete),
    en_dash: ($) => choice("--", $._en_dash_in_delete),

    backslash_escape: (_) => choice(/\\<\/#[^\r\n>]*>/, /\\[^\r\n]/),

    // `autolink = '<', (url_autolink | email_autolink), '>'`. The body outranks
    // a glued mention, which otherwise took `a@b.com` from `<a@b.com>`.
    autolink: ($) =>
      seq("<", choice($._autolink_body, $._autolink_body_ahead), ">"),
    _autolink_body: (_) =>
      token.immediate(prec(2, choice(AUTOLINK_URL, AUTOLINK_EMAIL))),

    // A cross-reference with auto text, grammar.ebnf
    // `auto_text_link = "</#", crossref_id, '>'`. It is NOT an autolink: the
    // spec's autolink is a URL or an email address, and this one carries a
    // heading id that the renderer resolves to the target's own text
    // (carve-js turns `</#Intro>` into `<a href="#Intro">Intro</a>`). The
    // grammar had no rule for it, so the loose `autolink` above took the whole
    // run and every editor colored a crossref as a URL - a name that says
    // something false about the document, which is the failure mode the
    // construct ledger tracks (markup-carve/carve-grammars#311).
    //
    // The id takes at least one character, so `</#>` forms no crossref, and it
    // takes non-ASCII: automatic heading ids preserve Unicode and case, so
    // a crossref to an accented heading has to be writable.
    //
    // ONE TOKEN, not a `seq` of three like `autolink` above. Spelled as a
    // sequence, the `</#` opener is committed before the id is read, and a
    // malformed run has no route back: an empty id and an id carrying a space
    // both parsed to an ERROR node where carve-js renders literal text, which
    // trades a wrong NAME for a wrong TREE. As one token the lexer simply does
    // not match it and the run falls back to the same text it does today. The
    // cost is that the brackets are not their own nodes, so `highlights.scm`
    // captures the whole crossref rather than concealing them.
    // Only a space or a line end stops the id: a tab, a form feed or a no-break
    // space is id content (spec 565).
    auto_text_link: (_) => token(seq("</#", /[^> \r\n]+/, ">")),

    // A name takes an INTERNAL dot: `tagName = tagChar+ (tagDot tagChar+)*`
    // with `tagDot = "." &tagChar` (resources/carve-core.ohm), so `@john.doe`
    // and `#release-1.0` are one name each and the sentence-ending dot of
    // `Reach @john.` is not.
    mention: ($) => seq(token(seq("@", NAME_WITH_LETTER)), $._word_end),

    tag: ($) => seq(token(seq("#", NAME_WITH_LETTER)), $._word_end),

    _sigil_run_text: (_) => token(SIGIL_RUN_BEFORE_LETTER),
    // A name with no letter is text (C2-I-092), kept as one token: a lone
    // sigil token before a digit run made the parse quadratic.
    _sigil_name_text: (_) => token(prec(-1, seq(/[#@]/, NAME_WORD_END))),
    // An attribute block that attaches to nothing is one atom of text
    // (C2-I-035); every opener token outranks it.
    _attribute_atom_text: (_) => token(ATTRIBUTE_ATOM),

    // `extension = ":" extName "[" extContent "]"` (resources/carve-core.ohm).
    // The bracket holds INLINE content: `:code[*b*]` renders the strong inside
    // its span. The `]` at bracket depth zero cuts the payload before inline
    // parsing, even inside code or a comment; an escaped `]` does not, and an
    // unbalanced `[` falls back to the first unescaped `]` (carve#4513).
    // The opener stays one token so a malformed run - no bracket, no
    // name - falls back to text rather than committing to an ERROR.
    _extension_marker: (_) => token(seq(":", EXTENSION_NAME, "[")),
    extension_inline: ($) =>
      seq(
        alias($._extension_marker, $.extension_marker_begin),
        $._extension_content_begin,
        optional(field("content", alias($._extension_content, $.content))),
        alias($._extension_end, "]"),
      ),
    // A soft line break is content: `:span[a` / `b]` is one extension
    // (corpus 351-a-bracketed-construct-spanning-a-line-boundary-7).
    _extension_content: ($) =>
      prec.left(
        repeat1(
          choice(
            $._inline_element,
            $._newline_inline,
            $._whitespace1,
            $._table_continuation_seam,
            $._erased_line,
          ),
        ),
      ),

    // A `:name:` symbol: the first name char is a letter, digit, `+` or `-`
    // (so `:+1:` / `:-1:` parse), never `_`; the rest may add `_`. (carve#261)
    // The name does not end with a hyphen (C2-I-093), so `:-:` is text.
    symbol: (_) =>
      token(seq(":", /[a-zA-Z0-9+]|[a-zA-Z0-9+-][\w+-]*[\w+]/, ":")),

    // Emphasis and strong are a little special as they don't allow spaces next
    // to begin and end markers unless using the bracketed variant.
    // The strategy to solve this:
    //
    // Begin: Use the zero-width `$._non_whitespace_check` token to avoid the `_ ` case.
    // End: Use `$._inline_without_trailing_space` to match inline without a trailing space
    //      and let the end token in the external scanner consume space for the `_}` case
    //      and not for the `_` case.
    emphasis: ($) =>
      seq(
        field("begin_marker", $.emphasis_begin),
        choice(
          $._emphasis_qualified_mark_begin,
          $._emphasis_mark_begin,
          prec.dynamic(-1, $._emphasis_combined_mark_begin),
        ),
        field("content", alias($._braced_span_content, $.content)),
        field("end_marker", $.emphasis_end),
      ),
    emphasis_begin: ($) => choice("{/", seq("/", $._non_whitespace_check)),

    bold_italic: ($) =>
      seq(
        field("begin_marker", $.bold_italic_begin),
        $._bold_italic_mark_begin,
        field("content", alias($._inline_without_trailing_space, $.content)),
        field("end_marker", $.bold_italic_end),
      ),
    // THE OPENER IS EXTERNAL, so the scanner can decline it. `/**/` is an
    // emphasis over two literal asterisks (spec fixture 130), and spelled as
    // the internal token `"/*"` the opener is longer than the `/` an emphasis
    // opens with: longest match takes both characters before any branch is
    // scored, so that reading was never offered and the document built
    // nothing. See `parse_bold_italic_star` in `src/scanner.c`.
    // A rejected opener within strong retains the enclosing span reading.
    // Separate checks let the scanner retain only the reading its closer permits.
    _bold_italic_open_decision: ($) =>
      seq($._bold_italic_open_check, $._bold_italic_star),
    _bold_italic_literal_open_decision: ($) =>
      choice(
        seq(
          $._bold_italic_literal_open_check,
          alias($._bold_italic_literal_star, "*"),
        ),
        prec.dynamic(
          3 * ELEMENT_PRECEDENCE,
          seq(
            $._bold_italic_scoped_open_check,
            alias($._bold_italic_literal_star, "*"),
          ),
        ),
      ),

    bold_italic_begin: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        seq("/", $._non_whitespace_check, $._bold_italic_open_decision),
      ),

    strong: ($) =>
      seq(
        field("begin_marker", $.strong_begin),
        choice($._strong_qualified_mark_begin, $._strong_mark_begin),
        field("content", alias($._braced_span_content, $.content)),
        field("end_marker", $.strong_end),
      ),
    strong_begin: ($) => choice("{*", seq("*", $._non_whitespace_check)),

    underline: ($) =>
      seq(
        field("begin_marker", $.underline_begin),
        $._underline_mark_begin,
        field("content", alias($._braced_span_content, $.content)),
        field("end_marker", $.underline_end),
      ),
    underline_begin: (_) => "{_",

    strikethrough: ($) =>
      seq(
        field("begin_marker", $.strikethrough_begin),
        $._strikethrough_mark_begin,
        field("content", alias($._braced_span_content, $.content)),
        field("end_marker", $.strikethrough_end),
      ),
    strikethrough_begin: (_) => "{~",

    // The syntax description isn't clear about if non-bracket can contain surrounding spaces.
    // The live playground suggests that yes they can, although it's a bit inconsistent.
    superscript: ($) =>
      seq(
        field("begin_marker", $.superscript_begin),
        $._superscript_mark_begin,
        field("content", alias($._inline, $.content)),
        field("end_marker", $.superscript_end),
      ),
    // Braced-only (spec PR 259): a bare `^` is literal text.
    superscript_begin: (_) => "{^",

    subscript: ($) =>
      seq(
        field("begin_marker", $.subscript_begin),
        $._subscript_mark_begin,
        field("content", alias($._inline, $.content)),
        field("end_marker", $.subscript_end),
      ),
    // Braced-only (spec PR 259): a bare `,` is literal text.
    subscript_begin: (_) => "{,",

    highlighted: ($) =>
      seq(
        field("begin_marker", $.highlighted_begin),
        choice($._highlighted_qualified_mark_begin, $._highlighted_mark_begin),
        field("content", alias($._braced_inline, $.content)),
        field("end_marker", $.highlighted_end),
      ),
    highlighted_begin: (_) => "{=",
    insert: ($) =>
      seq(
        field("begin_marker", $.insert_begin),
        $._insert_mark_begin,
        field("content", alias($._inline, $.content)),
        field("end_marker", $.insert_end),
      ),
    insert_begin: (_) => "{+",
    delete: ($) =>
      seq(
        field("begin_marker", $.delete_begin),
        $._delete_mark_begin,
        field("content", alias($._braced_inline, $.content)),
        field("end_marker", $.delete_end),
      ),
    delete_begin: (_) => "{-",

    // `{##}` is NOT an empty comment. Every braced construct's content slot is
    // a one-or-more repetition (carve#1447), so an empty one is literal text
    // and falls through to `_empty_braced_pair`. `{# #}`, whose content is a
    // single space, is still a comment.
    //
    // `editorial_comment = "{#", comment_content, "#}"`, and `comment_content`
    // is "any text until the matching `#}`, preserved literally"
    // (grammar.ebnf). ANY text: a `#` that is not the `#` of the closing `#}`
    // is body, so `{# renumber #4 #}` is one comment - and a SOFT LINE BREAK
    // is body too, so `a {# x` / `y #} z` is one comment whose body spans the
    // break, which is what carve-js renders.
    //
    // NOT A `token()`, and that is the point. A token is decided by the lexer
    // alone, with no idea of the container it sits in, so widening its class
    // to admit a line break buys the multi-line bodies and loses the block
    // quote: nothing strips a `> ` prefix for a token, so the prefix lands
    // inside the body. Spelled as a multi-token rule instead - the shape
    // `braced_comment` already has - the opener is a scanner token and the
    // body is a repetition inside the paragraph, so the break goes through the
    // machinery that knows where the paragraph is.
    //
    // 102 of the 286 generated bodies in markup-carve/carve-grammars#320's
    // sweep are written across a line break and every one of them leaked
    // (markup-carve/tree-sitter-carve#250). The single-line half of that row -
    // a body carrying a `#` - was closed separately (#248).
    //
    // KNOWN GAP, pinned in `test/corpus/carve.txt`: a continuation line that
    // OPENS A BLOCK is run past. carve-js ends the paragraph at a heading and
    // the comment with it; here the body is a repetition of characters and a
    // newline is one of them, so nothing asks the block machinery whether the
    // line still belongs to the paragraph. The braced comment reads it the same
    // way, which is why the gap is recorded for both rather than closed for one.
    editorial_comment: ($) =>
      seq(
        $._editorial_comment_begin,
        $._curly_bracket_span_mark_begin,
        $._editorial_comment_body,
        alias($._curly_bracket_span_end, "}"),
      ),

    // A `#` ON BOTH SIDES, like `_braced_comment_body`'s `%`, and for the same
    // reason: an editorial comment closes on `#}` and on nothing else, so a
    // `#` is body text unless a `}` follows it. That needs the character AFTER
    // the `#`, which is why it is `_comment_body_hash` in `src/scanner.c` and
    // not a token regex. A lone `}` is an ordinary body character.
    //
    // NO BACKSLASH ESCAPE. The content is LITERAL and "no escape is resolved"
    // (grammar.ebnf), so the first `#}` closes whatever precedes it.
    _editorial_comment_body: ($) =>
      seq(
        "#",
        field(
          "content",
          alias(repeat1(choice($._comment_body_hash, /[^#]/)), $.content),
        ),
        alias($._comment_hash_end_marker, "#"),
      ),

    // An EMPTY braced pair is not a construct (carve#1447): `{//}`, `{**}`,
    // `{__}`, `{~~}`, `{^^}`, `{,,}`, `{==}`, `{++}` and `{##}` are literal
    // text.
    //
    // One token, and matched ahead of every opener, because the grammar has no
    // empty-content alternative to fall back TO: every braced span requires
    // content between its markers, so an opener taken on `{/` reaches the
    // closer with nothing in between and the whole line comes back as ERROR.
    // A four-character token beats the two-character opener on length, so the
    // pair is decided before any construct commits.
    //
    // `{--}` is deliberately absent: it is the braced en dash (carve#1447),
    // a construct of its own rather than an empty deletion.
    // An include directive exists only as a block line (C2-N-002): its `{{` is
    // the scanner's token, emitted only where the whole line has the directive's
    // shape. In inline content `{{` is text.
    _include_block_directive: ($) =>
      includeDirective($, alias($._include_line_begin, $.include_open)),

    // TOLERANT after the path, deliberately. The one-token rule this replaces
    // matched anything between the braces, and a grammar that ERRORS on a
    // malformed directive is worse than one that over-matches: the no-error
    // sweep treats an ERROR node as a defect, and the processor's own answer to
    // a malformed directive is to leave it as text rather than to complain.
    // `include_extra` is what a part that is neither a section nor an option
    // lands in, so the shape stays parseable and a consumer can still tell the
    // recognized parts from the rest.
    _include_part: ($) =>
      choice(
        field("section", $.include_section),
        field("option", $.include_option),
        $.include_extra,
        alias($._include_option_without_value, $.include_extra),
      ),
    include_extra: (_) => token(/[^\s}]+/),
    // `@k:` with nothing after the colon. The `include_extra` token cannot
    // take it: `include_option_name` outranks it at the `@`, so without this
    // arm the directive fails and `@k` reads as a mention. A bare `@k` is an
    // `include_option` with no value (I1c).
    _include_option_without_value: ($) =>
      seq(
        alias($.include_option_name, "@"),
        alias($._include_option_colon, ":"),
      ),
    // Outranks `include_extra`, which is valid glued after a bare name and
    // would otherwise take `:v` whole on length.
    _include_option_colon: (_) => token(prec(2, ":")),

    // `{{` in inline content is text.
    _include_open_fallback: (_) => token("{{"),
    _section_only_include_text: (_) => token(SECTION_ONLY_INCLUDE),

    // Whitespace is not an `extra` in this grammar - it is content almost
    // everywhere - so the directive's padding is spelled. A RUN, and required
    // on both sides: `{{path}}` is ordinary text (grammar PART 6). BETWEEN the
    // parts it is optional, because `include_path` stops at `#` and `@` and
    // neither identifier class holds one, so `{{ c.crv@shift:1 }}` is well
    // formed (grammar PART 6 `include_options`).
    // Spaces only: `{{` followed by a tab is text (C2-B-201).
    _include_pad: ($) => choice($._space_run, $._mid_line_space),

    // The PARTS, not one opaque run. Highlighting only needs the directive not
    // to be shredded into `tag` and `mention`, which the context already
    // guarantees - but a structural editor selects and navigates by NODE, so a
    // single token leaves helix, neovim and zed with nothing to aim at, and a
    // language server has no anchor to offer path or section completion on.
    //
    // Every part is a token, so the `#` and `@` inside stay part of the
    // directive rather than reaching the inline rules.
    include_path: (_) =>
      token(
        choice(
          /[^#@}\s"“][^#@}\s]*/,
          /"(?:\\.|[^"\\\n])*"/,
          // A path in curly quotes is read as written (C2-B-202).
          /“[^”\n]+”/,
        ),
      ),
    // Higher token precedence than `include_extra`, which matches the same
    // characters: without it the tolerant catch-all wins the tie and a valid
    // selector is reported as "something else".
    include_section: (_) =>
      token(prec(1, seq("#", /[A-Za-z0-9_][A-Za-z0-9_-]*/))),
    // The value is optional in `include_options`, so a bare `@code` (I1c) is
    // an option with a name and no value.
    include_option: ($) =>
      seq(
        field("name", $.include_option_name),
        optional(
          seq(
            alias($._include_option_colon, $.include_option_separator),
            field("value", $.include_option_value),
          ),
        ),
      ),
    include_option_name: (_) =>
      token(prec(1, seq("@", /[A-Za-z_][A-Za-z0-9_-]*/))),
    // A value is an `attribute_value`, so the QUOTED forms are one value even
    // when they hold a space - grammar PART 6 `include_options` reads
    // `attribute_value`, and `quoted_value` admits both quote characters with a
    // backslash escape inside. The run stops at the newline, normative
    // [CARVE-P4-006]. Longest-match picks the quoted alternative when it
    // closes; an unterminated quote falls back to the unquoted run and still
    // stops at the space rather than pairing with a quote further along.
    //
    // `}` IS admitted inside the quoted alternatives, the `}}` pair included:
    // markup-carve/carve#2013 rules that a quoted run may hold the pair and
    // that the directive's closer is the first pair OUTSIDE any quoted run.
    // Nothing enforces that here, and nothing has to - the directive is
    // a `seq` ending in a `}}` token rather than a scan for the first pair, so
    // the closer falls out of the token boundaries. The unquoted alternative
    // keeps excluding `}`, so a pair can ONLY be consumed inside a run.
    //
    // The regex surfaces pay for this and this one does not: their quoted run
    // has to be matched to its closing quote before the closer is searched for,
    // which is the shape that backtracks (markup-carve/carve-grammars#417).
    //
    // The unquoted run also stops at `@` (`include_unquoted_value`,
    // markup-carve/carve#2780), so `@shift:1@lines:1-2` is two options. A
    // quoted value still holds `@`.
    //
    // Precedence 2 so it beats `include_extra` (valid there since a bare
    // `@k:` is tolerated) and `include_section` on the same characters.
    include_option_value: (_) =>
      token(
        prec(
          2,
          choice(/"(?:\\.|[^"\\\n])*"/, /'(?:\\.|[^'\\\n])*'/, /[^\s}@]+/),
        ),
      ),

    _empty_braced_pair: (_) =>
      token(
        choice(
          "{//}",
          "{**}",
          "{__}",
          "{~~}",
          "{^^}",
          "{,,}",
          "{==}",
          "{++}",
          "{##}",
        ),
      ),

    footnote_reference: ($) =>
      seq(
        $.footnote_marker_begin,
        $._square_bracket_span_mark_begin,
        // Characters up to the next unescaped `]`, not all blank, across
        // line breaks but no blank line (C2-I-079, C2-I-080, C2-I-087); a `[`
        // in it is no bracket (C2-I-076).
        alias(token(FOOTNOTE_LABEL), $.reference_label),
        alias($._square_bracket_span_end, $.footnote_marker_end),
      ),
    // The scanner's own mark where the label holds a `[`, which no fallback
    // reading of the `[^` takes. No definition can carry such a label, so a
    // block behind it is text.
    _bracket_footnote_reference: ($) =>
      seq(
        $.footnote_marker_begin,
        $._footnote_label_mark_begin,
        alias(token(FOOTNOTE_LABEL), $.reference_label),
        alias($._square_bracket_span_end, $.footnote_marker_end),
      ),
    footnote_marker_begin: (_) => "[^",

    reference_label: ($) => $._id,
    _id: (_) => /[\w_-]+/,
    // An identifier that must start with a letter or underscore. Used for
    // attribute keys: a digit- or hyphen-leading key (`12=v`, `-foo`) is not
    // an attribute, so it falls back to literal text.
    _id_no_digit_start: (_) => /[A-Za-z_][\w_-]*/,
    _explicit_identifier: (_) => /[A-Za-z0-9_][\w_-]*/,

    _image: ($) =>
      choice(
        $.full_reference_image,
        $.collapsed_reference_image,
        $.inline_image,
      ),
    full_reference_image: ($) =>
      seq(field("description", $.image_description), $._link_label),
    collapsed_reference_image: ($) =>
      seq(field("description", $.image_description), token.immediate("[]")),
    inline_image: ($) =>
      seq(
        field("description", $.image_description),
        field("destination", $.inline_link_destination),
      ),

    image_description: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        seq(
          $._image_description_begin,
          $._image_text_mark_begin,
          // C2-I-074: source text, no inline content.
          repeat(
            choice(
              $._image_text,
              alias($._image_escape, $.backslash_escape),
              $._newline_inline,
            ),
          ),
          alias($._square_bracket_span_end, "]"),
        ),
      ),
    _image_description_begin: (_) => "![",
    _image_escape: (_) => token.immediate(/\\[^\r\n]/),

    _link: ($) =>
      choice($.full_reference_link, $.collapsed_reference_link, $.inline_link),
    // A caret pair that C2-I-089 makes an ordinary bracket: its caret is text
    // of the link. The scanner gives the mark only there.
    _caret_link_text: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        seq(
          alias("[^", "["),
          $._caret_bracket_mark_begin,
          $._inline,
          alias($._square_bracket_span_end, "]"),
        ),
      ),
    _caret_link: ($) =>
      choice(
        alias($._caret_full_reference_link, $.full_reference_link),
        alias($._caret_collapsed_reference_link, $.collapsed_reference_link),
        alias($._caret_inline_link, $.inline_link),
      ),
    _caret_full_reference_link: ($) =>
      seq(field("text", alias($._caret_link_text, $.link_text)), $._link_label),
    _caret_collapsed_reference_link: ($) =>
      seq(
        field("text", alias($._caret_link_text, $.link_text)),
        token.immediate("[]"),
      ),
    _caret_inline_link: ($) =>
      seq(
        field("text", alias($._caret_link_text, $.link_text)),
        field("destination", $.inline_link_destination),
      ),
    full_reference_link: ($) => seq(field("text", $.link_text), $._link_label),
    // Its text is its label, and an empty label is none (C2-I-079).
    collapsed_reference_link: ($) =>
      seq(
        field("text", alias($._filled_link_text, $.link_text)),
        token.immediate("[]"),
      ),
    inline_link: ($) =>
      seq(
        field("text", $.link_text),
        field("destination", $.inline_link_destination),
      ),

    _filled_link_text: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        seq(
          $._bracketed_text_begin,
          $._square_bracket_span_mark_begin,
          $._inline,
          alias($._square_bracket_span_end, "]"),
        ),
      ),
    link_text: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        choice(
          seq(
            $._bracketed_text_begin,
            // The scanner's own mark where an inline link tail follows, which
            // no fallback reading of the bracket takes.
            choice($._square_bracket_span_mark_begin, $._link_text_mark_begin),
            $._inline,
            // Alias to "]" to allow us to highlight it in Neovim.
            // Maybe some bug, or some undocumented behavior?
            alias($._square_bracket_span_end, "]"),
          ),
          // Required as we track fallback characters between bracketed begin and end,
          // but when it's empty it skips blocks the inline link destination.
          // This is an easy workaround for that special case.
          "[]",
        ),
      ),

    // An INLINE NOTE, `^[content]`.
    //
    // The opener is ONE token so the lexer prefers it to a bare `^`, which is
    // what a bare caret falls back to; the scanner then refuses the mark when
    // the bracket closes immediately, so `^[]` stays a caret and an empty span
    // (spec corpus 307). Its brackets are otherwise an ordinary square-bracket
    // span and close with the same token.
    //
    // The content is `_note_inline`, which recognizes NO note and NO footnote
    // reference: the spec says a note's content recognizes neither, so `^[b]`
    // and `[^1]` inside a note are literal text and `[^1]{.k}` is a span over
    // `^1` (corpus 309). Modeled here rather than left to the renderer,
    // because the reference otherwise consumed the `]` the note needed to
    // close and the whole paragraph collapsed to ERROR.
    inline_note: ($) =>
      seq(
        alias($._inline_note_begin, "^["),
        $._inline_note_mark_begin,
        field("content", alias($._note_inline, $.content)),
        prec.dynamic(-ELEMENT_PRECEDENCE, alias($._inline_note_end, "]")),
      ),

    _span_begin: ($) =>
      prec.dynamic(
        ELEMENT_PRECEDENCE,
        choice(
          seq($._bracketed_text_begin, $._attributed_span_mark_begin),
          alias($._caret_span_begin, "["),
        ),
      ),
    span: ($) =>
      choice(
        seq(
          $._span_begin,
          field("content", alias($._inline, $.content)),
          // Prefer span over regular text + inline attribute.
          prec.dynamic(
            ELEMENT_PRECEDENCE,
            alias($._square_bracket_span_end, "]"),
          ),
          field("attribute", alias($._span_attribute, $.inline_attribute)),
        ),
        // AN EMPTY BRACKET RUN IS A SPAN TOO: `[]{.c}` renders
        // `<span class="c"></span>`. `_inline` is a `repeat1`, so the pair
        // needs its own spelling, the same `"[]"` `link_text` already carries
        // for `[](u)` (#363).
        seq(
          "[]",
          field("attribute", alias($._span_attribute, $.inline_attribute)),
        ),
      ),

    _bracketed_text_begin: (_) => "[",

    // C2-I-040 permits a block with no part only behind a bracket span.
    // Its own mark lets the scanner distinguish that host from all others.
    _span_attribute: ($) =>
      seq(
        $._curly_bracket_span_begin,
        $._span_attribute_mark_begin,
        attributeArgs($),
        alias($._curly_bracket_span_end, "}"),
        repeat(
          seq(
            $._inline_attribute_continue,
            "{",
            $._span_attribute_mark_begin,
            attributeArgs($),
            alias($._curly_bracket_span_end, "}"),
          ),
        ),
      ),

    // Each block starts only where the scanner has read a complete one
    // with at least one item: the lexer alone would take the longer
    // `_attribute_atom_text`. A malformed brace group stays independent text or
    // markup.
    inline_attribute: ($) =>
      repeat1(
        seq(
          $._inline_attribute_begin,
          "{",
          $._attribute_mark_begin,
          attributeArgs($),
          alias($._curly_bracket_span_end, "}"),
        ),
      ),
    // TWO ATTRIBUTES NEED A SEPARATOR BETWEEN THEM (PART 9 §15), so `{#i.c}`
    // and `{.sm:hover}` are not two items and their brace run stays literal.
    // `scan_valid_inline_attribute` in `src/scanner.c` applies the same rule;
    // both sides have to, or one marks a span the other cannot build.
    _attribute_args: ($) =>
      choice(
        // A payload of whitespace alone is still a block: `[x]{ }` is a span.
        repeat1($._attribute_separator),
        seq(
          repeat($._attribute_separator),
          $._attribute_item,
          repeat(seq(repeat1($._attribute_separator), $._attribute_item)),
          repeat($._attribute_separator),
        ),
      ),
    _attribute_item: ($) =>
      choice(
        $.class,
        $.identifier,
        $.key_value,
        $.language_attribute,
        $.boolean_attribute,
      ),
    _attribute_separator: ($) => choice($._whitespace1, $._newline_inline),

    _curly_bracket_span_begin: (_) => "{",

    _bracketed_text: ($) =>
      seq(
        $._bracketed_text_begin,
        $._square_bracket_span_mark_begin,
        $._inline,
        $._square_bracket_span_end,
      ),

    // The `[` is IMMEDIATE. A full reference is `[text][label]` with the two
    // bracket pairs touching: under `\n` and `\r\n` no spelling of a space, a
    // tab or a line break has ever been allowed between them, and
    // `collapsed_reference_link` already says so with its own
    // `token.immediate("[]")`. A plain `"["` said it only by accident. A lone
    // carriage return is this grammar's one EXTRA (see `extras` above), and an
    // extra is skipped wherever a token can start - so between the `]` that
    // closed the text and this `[` the whole blank line of a
    //
    //     [Apollo][moon]
    //
    //     [moon]: a.jpg
    //
    // written with lone carriage returns was skipped, and the label bound to
    // the DEFINITION's bracket instead of its own. Marking the bracket
    // immediate refuses the skip and costs nothing anywhere else: `\r` is the
    // only extra there is, so this is the same adjacency the other two
    // spellings already enforce.
    // `refTail = "[" refLabel? "]"` with `refLabel = (~"]" ~newline any)+`
    // (resources/carve-core.ohm), and `reference_label` subtracts a leading
    // `@` [CARVE-P3-003]: the label is a CHARACTER RUN, not inline content,
    // and one that begins with an at sign is no label at all. So `[t][@a]` is
    // not a reference and builds no mention in a slot the language keeps
    // literal (#335).
    _link_label: ($) =>
      seq(
        // The scanner offers the label only where one matches.
        $._link_label_start,
        token.immediate("["),
        field(
          "label",
          // A line comment in the label takes its `]` (C2-I-077); a blank
          // label is none (C2-I-079), and one led by `@` or `^` too (C2-I-078); it may wrap (C2-I-080); a backslash
          // escapes a `]` (C2-I-076).
          alias(
            token.immediate(
              /(?:(?:[^\]@^\\\r\n \t]|\\[^\r\n])|[ \t]+(?:[^\]\\\r\n \t]|\\[^\r\n]))(?:(?:[^\]\\\r\n \t]|\\[^\r\n])|[ \t]+(?:(?:[^\]\\\r\n \t%]|\\[^\r\n])|%(?:[^\]\\\r\n%]|\\[^\r\n])))*(?:[ \t]+%?)?(?:\r?\n[ \t]*(?:[^\]\\\r\n \t]|\\[^\r\n])(?:(?:[^\]\\\r\n \t]|\\[^\r\n])|[ \t]+(?:[^\]\\\r\n \t]|\\[^\r\n]))*[ \t]*)*/,
            ),
            $.link_label,
          ),
        ),
        token.immediate("]"),
      ),
    // `linkTail = "(" dest destTitle? ")"` in resources/carve-core.ohm. The
    // parenthesized run holds TWO slots, not one: a destination that admits no
    // whitespace, and an optional title that is one space and then a quoted
    // run. Both are immediate, so `[t](/u  "T")` and `[t](/u` + TAB + `"T")`
    // are paragraphs (corpus 262, 257) and `[x](a b)` is one too.
    inline_link_destination: ($) =>
      seq(
        $._parens_span_begin,
        $._parens_span_mark_begin,
        choice(
          seq(
            $._inline_link_url,
            optional(
              seq(
                $._link_title_space,
                field("title", alias($._inline_link_title, $.link_title)),
                optional(token.immediate(/ +/)),
              ),
            ),
          ),
          // An empty destination takes no padding of its own: `( )` is no
          // tail, and only spaces follow a title (C2-I-067 to C2-I-069).
          optional(
            seq(
              $._link_title_space,
              field("title", alias($._inline_link_title, $.link_title)),
              optional(token.immediate(/ +/)),
            ),
          ),
        ),
        alias($._parens_span_end, ")"),
      ),
    // `destTitle = titleSp (titleQuoted | titleSquoted)`, `titleSp = " "`: exactly one
    // space, and the title is one token so no extra can be skipped inside it.
    _link_title_space: (_) => token.immediate(" "),
    _inline_link_title: ($) =>
      choice(
        seq(
          token.immediate('"'),
          repeat(
            choice(
              token.immediate(/(?:[^"\\\r\n]|\\[^\r\n])+/),
              seq($._newline_inline, optional($._block_quote_prefix)),
            ),
          ),
          token.immediate('"'),
        ),
        seq(
          token.immediate("'"),
          repeat(
            choice(
              token.immediate(/(?:[^'\\\r\n]|\\[^\r\n])+/),
              seq($._newline_inline, optional($._block_quote_prefix)),
            ),
          ),
          token.immediate("'"),
        ),
      ),
    _parens_span_begin: (_) => "(",

    // The DELIMITED inline comment, grammar.ebnf
    // `braced_comment = "{%", {character - "%}"}, "%}"`. It was named
    // `inline_comment` here, which is the spec's name for the OTHER inline
    // comment - the `%%` run to end of line, which this grammar calls
    // `trailing_comment`. Two constructs, and the name of one of them sat on
    // the other; a consumer reading node names got a false answer about which
    // comment it was looking at, and the construct ledger could not record
    // either row honestly (markup-carve/carve-grammars#311). Renamed rather
    // than aliased: an alias would leave both names live and the wrong one is
    // the one people already use.
    // NO LEADING WHITESPACE. The production is `"{%", ..., "%}"`, so a comment
    // glued to a word or to an element is still one: `a{% c %} b` renders
    // `a b` and `*b*{% c %} x` renders an unclassed strong (#359).
    braced_comment: ($) =>
      seq(
        $._braced_comment_begin,
        $._curly_bracket_span_mark_begin,
        $._braced_comment_body,
        alias($._curly_bracket_span_end, "}"),
      ),

    // THE BRACED COMMENT'S BODY IS NOT `_comment`, and the two differ in the
    // characters this construct is about.
    //
    // `_comment` above is the ATTRIBUTE comment - `{.a %note% .b}` - which ends
    // at a bare `%` or at the attribute's own `}`, so its content excludes both
    // characters. `braced_comment = "{%", {character - "%}"}, "%}"` excludes
    // neither: it runs to the first `%}` and a lone `%` or a lone `}` is body
    // text. Sharing one rule gave the braced comment the attribute's reading,
    // and a body holding either character ended the comment early - so
    // `{% 50% off %}` and `{% a } b %}` were not comments at all and the
    // markup after them coloured. 185 of 469 generated bodies leaked that way
    // (markup-carve/carve-grammars#320's sweep); the ticket's own sample, a
    // body written across a line break, was already inert, which is why one
    // sample per construct could not find this.
    //
    // `}` is an ordinary body character here, and a `%` is one unless a `}`
    // follows it - which needs the character AFTER the `%` and so is
    // `_comment_body_percent` in `src/scanner.c` rather than a token regex.
    //
    // NO BACKSLASH ESCAPE. `_comment` admits `backslash_escape`; this body must
    // not, because the first `%}` closes whatever precedes it: carve-js renders
    // `a {% \%} %} z` as `a  %} z`, the comment ending at the `%}` right after
    // the backslash. With `}` admitted as content an escape branch would carry
    // the comment past that closer instead.
    _braced_comment_body: ($) =>
      seq(
        "%",
        field(
          "content",
          alias(repeat(choice($._comment_body_percent, /[^%]/)), $.content),
        ),
        alias($._comment_end_marker, "%"),
      ),

    // Trailing inline comment: `text %% to end of line` - EXTERNAL, declared
    // in `externals` below rather than here. The `%%` marker comments out the
    // rest of the physical line, preceded by a space or tab so `a%%b` / `50%%
    // off` stay literal; it does NOT consume the newline, so the line's
    // structure and soft-break are preserved. Also stops early at a forced
    // span's or the combined token's own closer (CARVE-P9-042 SS21a) when one
    // is open, which a fixed token regex cannot ask - see
    // `innermost_comment_bound` / `parse_trailing_comment` in src/scanner.c.
    // IN A TABLE CELL THE COMMENT ENDS AT THE CELL'S PIPE. `| d %% tail | e |`
    // keeps both cells, `d` and `e`: spelled to the end of the line, the
    // comment took the row's closing pipes and the row came back as an ERROR
    // (#367). An escaped pipe is content, so it does not end the comment.
    _cell_trailing_comment: (_) =>
      token(seq(/[ \t]/, "%%", /([^\r\n|\\]|\\[^\r\n])*/)),

    raw_inline: ($) =>
      seq(
        field(
          "begin_marker",
          alias($._verbatim_begin, $.raw_inline_marker_begin),
        ),
        field("content", alias($._verbatim_body, $.content)),
        field("end_marker", alias($._verbatim_end, $.raw_inline_marker_end)),
        field("attribute", $.raw_inline_attribute),
      ),
    raw_inline_attribute: (_) => token.immediate(/\{=[A-Za-z][A-Za-z0-9_-]*\}/),
    inline_math: ($) =>
      seq(
        field("math_marker", alias(choice("$$", "$"), $.math_marker)),
        field("begin_marker", alias($._verbatim_begin, $.math_marker_begin)),
        field("content", alias($._verbatim_body, $.content)),
        field("end_marker", alias($._verbatim_end, $.math_marker_end)),
      ),
    // Inline literal: a `!` prefix on a verbatim span (`` !`…` ``). Structurally
    // identical to inline_math, swapping the `$`/`$$` marker for `!`; renders as
    // literal prose, so highlights.scm captures it plainly and injections.scm
    // leaves it uninjected. A trailing `{…}` attaches as an ordinary inline
    // attribute block, like any other inline element.
    // It outranks a raw inline behind a text `!`: the prefix takes the run,
    // and a `{=format}` after it is no raw marker (C2-I-018, C2-I-021).
    inline_literal: ($) =>
      prec.dynamic(
        1,
        seq(
          field("marker", alias("!", $.literal_marker)),
          field("open", alias($._verbatim_begin, $.literal_marker_begin)),
          field("content", alias($._verbatim_body, $.content)),
          field("close", alias($._verbatim_end, $.literal_marker_end)),
        ),
      ),
    verbatim: ($) =>
      seq(
        field(
          "begin_marker",
          alias($._verbatim_begin, $.verbatim_marker_begin),
        ),
        field("content", alias($._verbatim_body, $.content)),
        field("end_marker", alias($._verbatim_end, $.verbatim_marker_end)),
      ),

    // AN UNCLOSED RUN IS READ ONE LINE AT A TIME. Its content used to be a
    // single token that swallowed every following line up to the paragraph's
    // end, which left the scanner no position to decide from: a fence below
    // the run interrupts the paragraph only when a closer lies ahead of it,
    // the lookahead that answers that reads to the end of the document, and
    // the external lexer cannot rewind (tree-sitter-carve#427). With a token
    // per line the decision is taken between them, where reading ahead costs
    // nothing: `_verbatim_continue` is the scanner saying the next line is
    // still content.
    //
    // A comment-only line inside a line block (`::: |`) is the one line a
    // continued run does NOT read as content: the reference strips it, so the
    // scanner hands it back as its own `comment_line`, a sibling the
    // inline-reading gate subtracts from the span's text rather than text
    // itself (tree-sitter-carve#320 row 6).
    _verbatim_body: ($) =>
      seq(
        $._verbatim_content,
        repeat(
          seq(
            $._verbatim_continue,
            choice(
              $._verbatim_content,
              alias($._verbatim_comment_line, $.comment_line),
            ),
          ),
        ),
      ),

    _todo_highlights: ($) => choice($.todo, $.note, $.fixme),
    todo: (_) => choice("TODO", "WIP"),
    note: (_) => choice("NOTE", "INFO", "XXX"),
    fixme: (_) => "FIXME",

    // These exists to explicit trigger an LR collision with existing
    // prefixes. A collision isn't detected with a string and the
    // catch-all `_text` regex.
    //
    // Don't use dynamic precedence on the fallback, instead use it
    // on span end tokens to prevent these branches from getting pruned
    // when the tree grows large.
    //
    // Block level collisions handled by the scanner scanning ahead.
    _symbol_fallback: ($) => symbolFallback($, {}),

    _note_symbol_fallback: ($) => symbolFallback($, { notes: false }),

    // Used to branch on inline attributes that may follow any element.
    _curly_bracket_span_fallback: ($) =>
      seq("{", choice($._curly_bracket_span_mark_begin, $._in_fallback)),

    // It's a bit faster with repeat1 here.
    // Leading word-boundary guard for mention / tag / symbol (PART 9 §7): a
    // word run glued to one of them swallows it, so it stays literal text.
    // `me@example.com`, `a#b`, `a:b:c`, `10:30:` and `x:rocket:` are text.
    _glued_mention: ($) =>
      choice(
        seq(
          token(prec(1, seq(/[\p{L}\p{N}]+/, "@", NAME_WORD_END))),
          $._word_end,
        ),
        token(prec(1, seq(/[\p{L}\p{N}]+/, "@", NAME_DASH_END))),
      ),
    _glued_tag: ($) =>
      choice(
        seq(
          token(prec(1, seq(/[\p{L}\p{N}]+/, "#", NAME_WORD_END))),
          $._word_end,
        ),
        token(prec(1, seq(/[\p{L}\p{N}]+/, "#", NAME_DASH_END))),
      ),
    _glued_symbol: (_) =>
      token(prec(1, /[A-Za-z0-9_]+:[a-zA-Z0-9+-][a-zA-Z0-9_+-]*:/)),
    // A sigil behind a letter or number starts no form (C2-I-090), so
    // `config:items[0]` holds no extension; the bracket after it stays one.
    _glued_extension_name: (_) =>
      token(prec(1, /[\p{L}\p{N}]+:[a-zA-Z_][a-zA-Z0-9_-]*/)),
    _colon_extension_text: (_) => token(prec(1, /::[A-Za-z_][A-Za-z0-9_-]*\[/)),

    // `gluedMarker = ("@" | "#") tagName` (resources/carve-core.ohm): a marker
    // glued to the END of a name opens nothing, so `#i#j` is one tag and `#j`
    // is text. It outranks `mention` and `tag`, which match the same run.
    _glued_marker: ($) =>
      choice(
        seq(token.immediate(prec(1, seq(/[@#]/, NAME_WORD_END))), $._word_end),
        token.immediate(prec(1, seq(/[@#]/, NAME_DASH_END))),
      ),

    _text: (_) => repeat1(/[^ \t\r\n]/),
  },

  externals: ($) => [
    // Used as default value in scanner, should never be referenced.
    $._ignored,

    // Token to implicitly terminate open blocks,
    // for instance in this case:
    //
    //    :::
    //    ::::
    //    txt
    //    :::   <- closes both divs
    //
    // `_block_close` is used to close both open divs,
    // and the outer most div consumes the optional ending div marker.
    $._block_close,

    // Different kinds of newlines are handled by the external scanner so
    // we can manually track indent (and reset it on newlines).
    $._eof_or_newline,
    // `_newline` is a regular newline, and is used to end paragraphs and other blocks.
    $._newline,
    // `_newline_inline` is a newline that's only valid inside an inline context.
    // It contains logic on when to terminate a paragraph.
    // When a paragraph should be closed, `_newline_inline` will not be valid,
    // so `_newline` will have to be used, which is only valid at the end of a paragraph.
    $._newline_inline,
    // A zero-width whitespace check token.
    $._non_whitespace_check,
    $._highlighted_open_check,
    // A hard line break that doesn't consume a newline.
    $.hard_line_break,

    // Detects a frontmatter delimiters: `---`
    // Handled externally to resolve conflicts with list markers and thematic breaks.
    $.frontmatter_marker,

    // Blocks.
    // The external scanner keeps a stack of blocks for context in order to
    // match and close against open blocks.

    // Headings open and close sections, but they're not exposed to `grammar.js`
    // but is used by the external scanner internally.
    $._heading_begin,

    // Matches div markers with varying number of `:`.
    $._div_begin,
    $._div_end,
    // Matches code block markers with varying number of `.
    $._code_block_begin,
    $._code_block_end,
    // NOTE: this array is POSITIONAL - its order must match the TokenType enum
    // in src/scanner.c exactly.
    $._comment_fence_begin,
    $._comment_fence_content,
    $._comment_fence_end,
    // Zero-width, emitted where a `:::` run is NOT an opener. Refusing there
    // leaves the colons consumed; emitting hands them back.
    $._not_a_container_opener,
    // There are lots of lists in Carve that shouldn't be mixed.
    // Parsing a list marker opens or closes lists depending on the marker type.
    $.list_marker_dash,
    $.list_marker_star,
    // `list_marker_task_begin` only matches opening `- ` or `* `, but
    // only if followed by a valid task box. `+` is never a bullet in Carve,
    // so it cannot open a task list either.
    // This is done to allow the task box markers like `x` to have their own token.
    $._list_marker_task_begin,
    $.list_marker_definition,
    $.list_marker_description,
    $.list_marker_decimal_period,
    $.list_marker_lower_alpha_period,
    $.list_marker_upper_alpha_period,
    $.list_marker_lower_roman_period,
    $.list_marker_upper_roman_period,
    $.list_marker_decimal_paren,
    $.list_marker_lower_alpha_paren,
    $.list_marker_upper_alpha_paren,
    $.list_marker_lower_roman_paren,
    $.list_marker_upper_roman_paren,
    $.list_marker_decimal_parens,
    $.list_marker_lower_alpha_parens,
    $.list_marker_upper_alpha_parens,
    $.list_marker_lower_roman_parens,
    $.list_marker_upper_roman_parens,
    // List item continuation consumes whitespace indentation for lists.
    $._list_item_continuation,
    // `_list_item_end` is responsible for closing an open list,
    // if indent or list markers are mismatched.
    $._list_item_end,
    // `_indented_content_spacer` is either a blankline separating
    // indented content or a zero-width marker if content continues immediately.
    //
    //    - a
    //              <- spacer
    //      ```
    //      x
    //      ```
    //      b       <- zero-width spacer (followed by a list item continuation).
    //
    $._indented_content_spacer,
    // Paragraphs are anonymous blocks and open blocks aren't tracked by the
    // external scanner. `close_paragraph` is a marker that's responsible
    // for closing the paragraph early, for example on a div marker.
    $._close_paragraph,
    $._block_quote_begin,
    // `block_quote_continuation` continues an open block quote, and can be included
    // in other elements. For example:
    //
    //    > a   <- `block_quote_begin` (before the paragraph)
    //    > b   <- `block_quote_continuation` (inside the paragraph)
    //
    $._block_quote_continuation,
    $._thematic_break_dash,
    $._thematic_break_star,
    // Footnotes have significant whitespace and can contain blocks,
    // the same as lists.
    $._footnote_mark_begin,
    $._footnote_continuation,
    $._footnote_end,
    // Link reference definitions needs to make sure
    // that inline content doesn't escape the label brackets
    // or continue into other lines, like this:
    //
    //    [one_]: /can_have_many_underscores_in_url
    //    [two_]: /should_not_be_emphasis
    //
    // The above should be two definitions, not a paragraph with emphasis.
    $._link_ref_def_mark_begin,
    $._link_ref_def_label_end,
    // Table begin consumes a `|` if the row is a valid table row.
    // In Carve the number of table cells don't have to match for in the table.
    // The different types are here to let the scanner take care of the detection
    // to avoid tree-sitter branching.
    // `header`, `separator`, and `row` are just different types of table rows.
    $._table_header_begin,
    $._table_separator_begin,
    $._table_row_begin,
    // `_table_row_end_newline` consumes the ending newline.
    $._table_row_end_newline,
    // `_table_cell_end` consumes the ending `|`.
    $._table_cell_end,
    // Table captions have significant whitespace but contain only inline.
    $._table_caption_begin,
    $._table_caption_end,
    // The `{` that begins a block attribute (scans the entire attribute to avoid
    // excessive branching).
    $._block_attribute_begin,
    // A comment can be closed by a `%` or implicitly when the attribute closes at `}`.
    $._comment_end_marker,
    $._comment_close,

    // Inline elements.

    // Zero-width check if a standalone comment is valid.
    $._braced_comment_begin,

    // Verbatim is handled externally to match a varying number of `,
    // and to close open verbatim when a paragraph ends with a blankline.
    $._verbatim_begin,
    $._verbatim_end,
    $._verbatim_content,

    // The different spans.
    // Begin is marked by a zero-width token and the end is the actual
    // ending token (such as `_}`).
    $._emphasis_mark_begin,
    $.emphasis_end,
    $._strong_mark_begin,
    $.strong_end,
    $._underline_mark_begin,
    $.underline_end,
    $._strikethrough_mark_begin,
    $.strikethrough_end,
    $._superscript_mark_begin,
    $.superscript_end,
    $._subscript_mark_begin,
    $.subscript_end,
    $._highlighted_mark_begin,
    $.highlighted_end,
    $._insert_mark_begin,
    $.insert_end,
    $._delete_mark_begin,
    $.delete_end,
    // Spans where the external scanner uses a zero-width begin marker
    // and parser the end token as ), } or ].
    $._parens_span_mark_begin,
    $._parens_span_end,
    $._curly_bracket_span_mark_begin,
    $._curly_bracket_span_end,
    $._square_bracket_span_mark_begin,
    $._square_bracket_span_end,

    // A signaling token that's used to signal that a fallback token should be scanned,
    // and should never be output.
    // It's used to notify the external scanner if we're in the fallback branch or in
    // if we're scanning a span. This so the scanner knows if the current element should
    // be stored on the stack or not.
    // `{:TAG}`. External because the tag is only a language attribute when it
    // ENDS at an attribute boundary, which a token regex cannot ask - see
    // parse_language_attribute in src/scanner.c.
    $.language_attribute,

    $._in_fallback,

    // Never valid and is only used to signal an internal scanner error.
    $._error,

    // A lone `+` on its own line: the list/block-quote continuation marker
    // (PART 9 §17). Appended at the END to keep all existing external indices
    // aligned with the `TokenType` enum in scanner.c.
    $.list_continuation_marker,

    // Bold-italic `/*…*/`, the one span whose delimiters are two characters
    // and not mirror images. Appended for the same reason as the marker above.
    $._bold_italic_mark_begin,
    $.bold_italic_end,

    // Opens an inline note, `^[content]`. Appended for the same index reason.
    $._inline_note_mark_begin,

    // The note's `^[`. External so the scanner can refuse the EMPTY note
    // before the characters are consumed, which is what keeps `^[]` a literal
    // caret and an empty span.
    $._inline_note_begin,
    // The note's own closer. Its own token, and its own inline type in the
    // scanner, so a bracket nested in the content does not count against it.
    $._inline_note_end,

    // A `+ ` row is admitted only after the scanner verifies that the entire
    // physical line is made of pipe-terminated continuation cells.
    $._table_continuation_row,

    // A NUL byte standing in a line of content. Appended last for the same
    // index reason as the tokens above, and external because tree-sitter's
    // internal lexer reserves the value 0 for end-of-input - see NUL_BYTE in
    // src/scanner.c.
    $._nul_byte,

    // A `%` standing in a braced comment's BODY - not the `%` of its closing
    // `%}`. Appended last for the same index reason as the tokens above it.
    $._comment_body_percent,

    // The reserved kind word `figure` on a BARE colon-fence opener. Appended
    // last for the same index reason as the tokens above it.
    $._figure_group_marker,

    // The `{` of an editorial comment, `{# … #}`. External because the same
    // `{` can open an id attribute (`{#id}`), and the two are told apart only
    // by what closes them - see `parse_open_curly_bracket` in src/scanner.c.
    // Appended last for the same index reason as the tokens above it.
    $._editorial_comment_begin,

    // A `#` STANDING IN AN EDITORIAL COMMENT'S BODY - one that is not the `#`
    // of the closing `#}`. Appended last for the same index reason.
    $._comment_body_hash,

    // The `#` that closes an editorial comment, the one a `}` follows.
    // Appended last for the same index reason.
    $._comment_hash_end_marker,

    // The `^` OF A CAPTION together with its whole separator run. Appended
    // last for the same index reason as the tokens above it, and external
    // because the decision needs the REST OF THE LINE: a caret whose run
    // reaches the end of the line opens no caption - see
    // `parse_caption_begin` in src/scanner.c.
    $._caption_begin,

    // The literal reading of a BRACED opener, valid only right after one. See
    // `symbolFallback`. Appended last for the same index reason.
    $._braced_fallback,
    // A dash run inside a braced delete, split so its closer keeps its `-`.
    $._em_dash_in_delete,
    $._en_dash_in_delete,
    $._delete_dash,
    // a run of text and bare delimiters that open and close nothing.
    // The scanner reads it left to right, so it knows the character BEFORE each
    // delimiter - the half of the word-boundary rule a token regex cannot say.
    $._literal_run,
    $.braced_operator_run,
    // The `*` of a bold-italic opener, external so the scanner can decline it
    // where no span can follow. See `parse_bold_italic_star`.
    $._bold_italic_star,
    // An inline attribute's mark after its `{`. See `parse_attribute_mark_begin`.
    $._attribute_mark_begin,
    // Zero width, between two lines of an unclosed verbatim run: the scanner
    // has decided the next line continues the run rather than ending it. See
    // `_verbatim_body`.
    $._verbatim_continue,
    // A comment-only line read across an open run inside a line block. See
    // `_verbatim_body`.
    $._verbatim_comment_line,
    // Zero width, at a one-cell row's closing `|`, when an inline span is
    // open and the next line is a `+` continuation row. See `_cell_inline`.
    $._table_row_continuation_seam,

    // `text %% to end of line`. Appended last for the same index reason as
    // the tokens above it, and external so it can stop at a forced span's or
    // the combined token's own closer instead of the physical line's end -
    // see the definition's own comment above and `parse_trailing_comment` in
    // src/scanner.c.
    $.trailing_comment,
    $._empty_list_continuation_marker,
    $._after_label_invalid,
    $._after_title_invalid,
    $._repeated_title_begin,
    $._label_start_comment,
    $._term_comment,
    $._table_quote_continuation,
    $._table_escaped_cell_end,
    $._table_list_row_check,
    $._table_list_end,
    $._attributed_span_mark_begin,
    $._bold_italic_literal_lt,
    $._inline_attribute_continue,
    $._bold_italic_open_check,
    $._bold_italic_scoped_open_check,
    $._bold_italic_literal_open_check,
    $._emphasis_combined_mark_begin,
    $._container_invalid_metadata,
    $._strong_qualified_mark_begin,
    $._bold_italic_literal_star,
    $._emphasis_qualified_mark_begin,
    $._word_end,
    $._highlighted_qualified_mark_begin,
    $._literal_star,
    $._literal_slash,
    $._extension_content_begin,
    $._extension_literal_check,
    $._extension_end,
    $._literal_slash_boundary,

    // Zero-width, emitted only where a fence-shaped run with no closer ahead
    // stands below an open description body. Appended last for the same index
    // reason as the tokens above it.
    $._lazy_description_fence,

    // Zero-width: a cell with nothing between its pipes. Appended last.
    $._empty_table_cell,
    // ASCII pad is an empty URL only when the next byte closes the tail.
    $._empty_link_padding,
    $._delimited_table_begin,
    $._plus_owner_check,
    $._quoted_plus_owner_check,
    $._quoted_list_item_continuation,
    $._unhosted_block_quote_continuation,
    $._refused_plus_line,
    $._attached_quote_prefix,
    $._frontmatter_unclosed_marker,
    $._frontmatter_rest,
    $._after_bare_closer,
    // One space between words; see `_whitespace1`.
    $._mid_line_space,
    $._erased_line_newline,
    $._erased_link_definition,
    $._erased_abbreviation_definition,
    $._table_row_continuation_plus,
    $._table_row_continuation_line,
    $._cell_marker_begin,
    // `* [ ]`; `_list_marker_task_begin` is the `-` spelling. Two tokens so a
    // boxed item joins the list of its own bullet character (C2-B-049).
    $._list_marker_task_star_begin,
    // The `{{` of a line that holds one include directive and nothing else.
    $._include_line_begin,
    $._table_comment_line,
    // A line comment after a row's closing pipe or row attribute (C2-B-167).
    $._table_row_comment,
    // Zero-width: a task box follows an ordered marker (C2-B-046).
    $._list_task_box,
    // Zero-width, at a block image or display math line that starts a
    // paragraph (C2-B-017).
    $._caption_host_line,
    $._typed_frontmatter_marker,
    $._typed_frontmatter_unclosed_marker,
    $._attributed_frontmatter_marker,
    $._attributed_frontmatter_unclosed_marker,
    // The line end of a root definition line whose next line continues it
    // (C2-B-083, C2-B-084).
    $._abbreviation_continuation,
    $._link_tail_continuation,
    $._link_attribute_continuation,
    // C2-I-067: a destination whose parentheses balance, which no regex reads.
    $._inline_link_url,
    // The mark behind an `![` that opens no image.
    $._image_span_mark_begin,
    // The bracket mark behind a caret pair that C2-I-089 makes ordinary.
    $._caret_bracket_mark_begin,
    $._footnote_label_mark_begin,
    $._link_text_mark_begin,
    $._link_label_start,
    $._snippet_definition_begin,
    $._snippet_value_begin,
    $._snippet_block_begin,
    $._snippet_use_begin,
    $._leaf_extension_begin,
    $._span_attribute_mark_begin,
    // The `{` of an attribute run that ends a fence or div opener (C2-B-254).
    $._opener_attribute_begin,
    // The mark of an image that forms, which no fallback reading of the `![`
    // takes, and a run of its alt text up to an escape, line end or closer.
    $._image_text_mark_begin,
    $._image_text,
    // Never emitted: valid only right behind a `<`, where an autolink's body
    // may start.
    $._autolink_body_ahead,
    // Zero width, before a complete attribute block that follows an element.
    $._inline_attribute_begin,
    // `+-` standing alone and `(tm)` (C2-I-117).
    $.typographic_sign,
    // The `{` of the attribute run behind a row's closing pipe.
    $._table_row_attribute_begin,
    // Zero width, before the `!` of an `![` that forms a span and no image.
    $._mark_before_span,
    // The `[` behind that `!` where a caret follows, which the lexer would
    // otherwise take with it as a footnote's `[^`.
    $._caret_span_begin,
    // Zero width, before a brace line that does not end the section above it.
    $._attribute_run_check,
  ],
});
