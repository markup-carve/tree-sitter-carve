# Changelog

All notable changes to tree-sitter-carve are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.3] - 2026-12-30

Editors highlight attributes on every inline element again, and long lines, quotes and tables no longer slow the parser down or turn the rest of a document into an error.

Two node types are new: `table_row_attributes` and `typographic_sign`. A query that lists every node type needs an entry for them. An `inline_attribute` may now follow any inline element, and `include_directive` is a block only.

### Fixes

- An attribute block behind an inline element is an `inline_attribute` node again on emphasis, links, images, code and extensions, not only on spans (#869).
- `(tm)` and a lone `+-` are signs with a node of their own. A `+-` next to another plus or minus stays text, also when a comment stands between them (#869, #871).
- Headings and table cells are highlighted correctly in Neovim, which failed on a bare `=` in seven query patterns (#834).
- A code fence closes at a closer indented past its opener (#835).
- A quoted code fence closes after a blank quoted line, and a line of only spaces ends a quote (#842, #845, #847).
- Nested quoted fences no longer make the parser run without end (#843).
- A table cell glued to its closing pipe keeps its text, `|=SUM(A1)|` is no header cell, and a continuation row needs no space behind its plus (#836).
- A block attached by a plus line stays in its list item with its blank lines, captions and nested lists (#837).
- Link, image and footnote labels may wrap over any number of lines. An include inside a line of text is text (#838).
- An opener whose only closer stands in code or in a comment is text and no longer turns the rest of the document into an error (#840, #842, #851).
- An image description holds plain text and escapes, no other inline nodes (#851).
- Long lines of brackets, links, attributes, notes, extensions or words parse in linear time for many more inputs (#835, #851, #854, #855, #860, #863, #867, #868, #871).
- npm no longer asks for the `tree-sitter` runtime when only the grammar is used, `setLanguage(Carve)` type-checks in TypeScript, and `make` generates the parser again (#839).

### Improvements

- `querySource(name)` in the Node binding returns a shipped query in a form `Parser.Query` accepts (#841).
- An attribute block behind a table row is a `table_row_attributes` node (#869).
- The key of a `{table}` attribute has its reserved color on a fence opener and above an include (#869).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.2.2...0.2.3

## [0.2.2] - 2026-12-19

The parser reads the Carve 0.2.3 attribute run at the end of a code fence or div opener.

### Fixes

- A bare div title, a fence title or a fence label followed by further words keeps its block with invalid metadata instead of an error node, and a tab after the backtick run is no separator (C2-B-122, #829).
- A brace glued to the figure word no longer folds into the figure marker (#829).
- A fence or div label ends at its first closing bracket, so a nested or unbalanced label keeps its block, and a second title or words after a label become invalid metadata instead of an error or a paragraph (C2-B-117, C2-B-119, C2-B-122, #833).

### Improvements

- A code fence or div opener may end with an attribute run (`` ```js {.x} ``, `::: note {#n}`), parsed as an `opener_attributes` node and highlighted as attribute punctuation instead of an error. A `table` key on a csv or tsv opener makes a delimited table (C2-B-254, C2-B-255, #829).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.2.1...0.2.2

## [0.2.1] - 2026-12-12

The parser and highlight query read the final Carve 0.2.1 operator syntax.

### Fixes

- Whole operator runs prevent partial arrows and comparison signs inside short, long or compound text operators. The query highlights only the twelve exact arrows and three exact comparison signs (C2-I-115, C2-I-117, markup-carve/carve#8096, #8098, #825, #827).
- The scanner leaves `==>` and `===>` whole, so their first equals sign cannot be lost to a literal fallback (markup-carve/carve#8109).
- Glued fence metadata stays inside its code block without an error node (#820).
- Deeply nested lists parse in the WASM build after the tree-sitter CLI upgrade (#821).
- A column-zero `+` can attach a following block to a list item or quote under the Carve 0.2 rule (#822).

### Improvements

- Corpus and query tests cover the complete operator set and its text neighbors.

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.2.0...0.2.1


## [0.2.0] - 2026-12-04

### Breaking

- The grammar is Carve 0.2. The 0.2 grammar moved from `v2/` to the repository root (`grammar.js`, `src/`, `queries/`, `test/corpus/`) and replaced the Carve 0.1 grammar, its queries and its corpus. Every binding (C, Go, Node, Python, Rust, Swift, WASM) now loads the 0.2 grammar; use a 0.1.x release for Carve 0.1 (#727).
- The grammar name is `carve` again (it was `carve2` under `v2/`), so the exported symbol is `tree_sitter_carve`. Editors that pinned `v2/` drop that path (#727).

### Fixes

- A list nested by indentation past the depth limit no longer turns the whole document into an `ERROR` node; the marker past the limit is text in the innermost item (C2-B-190, #814).
- A caption in a list item, footnote or quote ends at a line not indented past its caret (#800).
- An attribute line above a block snippet use is a paragraph, and stacked attribute lines in a quote or item attach to the block below (#806, #808).
- Markers in quotes and footnotes end a label or line block only when that container owns them, and deeply nested brackets stop at the depth cap (#810).

### Improvements

- The generated parser has 10,397 states instead of 35,927, cutting its shared library size roughly in half without changing valid parse trees (#817).
- Repeated bracket and note probes in paragraphs, headings and rows parse in linear time (#789, #792, #797, #798).

- `queries/tags.scm` lists headings, ids, link and footnote definitions as symbols, and link, image and footnote references as references. `tree-sitter tags` and the syntax symbol pickers of Helix and Mitos read it.
- Snippet definitions (`{$name}: value`) and snippet uses (`{{ $name }}`, inline or alone on a line) parse into `snippet_definition` and `snippet_use` nodes; the highlight, locals and tags queries capture them (#803, #802).
- A table continuation row (`+` line) holds `table_cell` children and `|` tokens like a pipe row, and the table markers are highlighted (#689).
- A cell's marker run (`|={> .x}`) parses into its parts, and the substitution arrow and closer and the inline note opener are named tokens the highlight query paints (#690).
- Leaf extension lines (`::name[label]{attrs}`) parse into `leaf_extension` nodes, glued div names (`:::note`) open a div, and `std::vec[0]` is text (#811).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.1.14...0.2.0


## [0.1.14] - 2026-11-12

This release follows the Carve 0.1.14 readings: braced cell alignment, spaced thematic breaks, unclosed frontmatter, the inline extension closer and the PART 0 block layout (indented openers, quote reach, lazy lines).

### Fixes

- Padded link and image titles and citation separators parse the way the engine reads them (#637).
- An inline extension's content ends at its depth-zero `]`, so links, bracketed text and nested extensions open inside the payload (#643, markup-carve/carve#4513).
- A bare span around an inline extension whose first `]` sits in code keeps its closer instead of leaving an ERROR node (#644).
- An unclosed code run in a table cell ends before the spaces that pad the cell's closing pipe; a tab there stays content (#647).
- Spaced thematic breaks such as `* * *` and `- - -` parse as breaks, also with a trailing tab (#639, markup-carve/carve#4814).
- An unclosed `---` frontmatter opener reads as frontmatter, and a closer at the end of input without a final newline no longer leaves a MISSING node (#639, markup-carve/carve#5016, markup-carve/carve#5085).
- A letter or roman dot marker needs two spaces after it to open a list item, so `A. Smith said so` is a paragraph (#639, markup-carve/carve#4828).
- A quote nested behind a task box continues on later lines at the box's column (#639).
- A quote prefix may be indented (`> q` over `  > r`, `>  > r`), and an unprefixed list marker after a quoted list opens a list outside the quote (#653).
- Leading space no longer stops a block opener at the document, in a list item or in a quote: ` > r`, `  # h`, an indented fence, div, table, break, attribute or definition opens its block, and an opener short of an item's content column closes the item (#656, markup-carve/carve#3887).
- A span end right before a CR no longer refuses a later `{%`, `{#` or `{*` opener with CRLF or CR line ends (#639).
- Long one-line paragraphs of spans parse in linear time: column reads only a fallback needs are deferred (#649), and a bare closer right before another delimiter, as in `*/z/*`, `_z_*` or `~z~*`, no longer rereads the line (#652).
- A line of unclosed braced openers such as `{*z {*z` parses in linear time instead of quadratic (#687, #685).
- An incremental reparse no longer drops or adds a delimiter behind a bare `=` followed by `~`, `<` or `>`, so it gives the same tree as a fresh parse (#661, part of #655).
- An indented list marker short of an item's content column opens a sibling or a new list instead of folding into the item, and indented openers inside quoted items open their block (#663, #657, #658).
- A lazy line after a footnote's paragraph folds into the note unless it opens a block (#663, #659).
- A line short of an item after a closed `%%%` fence below the item's column is measured against the item again (#663, #662).
- A spaced break of a list's own marker, `- - -` after `- q`, is a thematic break instead of a nested item (#666, #664).
- An opener on an unprefixed line after a quoted paragraph, such as an unprefixed fence, ends the quote (#672, #665).
- An unprefixed line at a quoted item's or note's column no longer stays inside the quote (#676, #667).
- A one-line comment, reference definition or abbreviation definition between paragraph lines no longer splits the paragraph (#676, #668).
- A note or description body opens a child list at its content column, and a `: ` line past a description body is that body's content (#676, #673).
- Long lines of glued `=~` units and long lines of plain prose parse in linear time (#670, #674).
- An indented `: ` or `:: ` line short of a description body is a sibling in the definition list, also inside a quote where it left an ERROR node, and a term past a quoted body's column nests in the body (#679, #677).
- An incremental reparse after a bare `=` before `~ < > =` or a space, or after an inline attribute followed by a `{` that does not continue it, gives the same tree as a fresh parse; a fresh parse now reads such a `{` as the brace it is everywhere else (#675, part of #671 and #655).
- A quote line holding only its `>` and spaces at the end of input is a blank quote line, so an unclosed code run before it finishes parsing instead of running forever, and a paragraph before it no longer gives an ERROR tree (#681).
- An incremental reparse after an edit earlier on the same line no longer misreads the delimiter behind a `/` or `*` that opened nothing, so it gives the same tree as a fresh parse; a fresh parse now reads `/_x_` with an underline, as the engines do (#671, #655).
- A long line of inline attributes followed by a `{` that does not continue them, or of bracketed text followed by an unclosed `{`, parses in linear time (#684).

### Improvements

- Braced table cell alignment (`|={>} Price |`, `|{<} a |`) parses into a `table_cell_attributes` node; the 0.1.13 glued prefix stays readable (#639, markup-carve/carve#5091).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.1.13...0.1.14

## [0.1.13] - 2026-10-25

Task lists now follow the published carve 0.1.13 task state rules.

### Fixes

- Progress `[/]` and blocked `[!]` markers parse as task items alongside the open alias `[_]` state (#633).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.1.12...0.1.13

## [0.1.12] - 2026-10-24

Quoted lists and continuation markers now keep their intended owners across lazy lines, blank lines, and nested quotes.

### Fixes

- Lazy quoted lines remain in the right quote and list item, including shallower quote prefixes and overindented markers (#603, #604, #605, #606, #607, #610, #621).
- A refused or unowned `+` stays paragraph text, while an accepted follower attaches to the open item after lazy or blank quoted lines (#612, #613, #615, #616).
- Padded lone table span markers `<` and `^` remain span cells (#625, markup-carve/carve#3585).

**Full Changelog**: https://github.com/markup-carve/tree-sitter-carve/compare/0.1.11...0.1.12

## [0.1.11] - 2026-10-23

This release follows the Carve 0.1.11 corpus, mainly the column rules for the `+` continuation marker.

### Fixed

- A lone `+` is a continuation marker only at column 0, after a quote prefix, or right after a block opener on the same line; an indented lone `+` is text (#576, #579).
- A `+` glued to a quote prefix (`>+`, `>>+`) is text: a quote-prefixed marker needs one space after each `>` (#581).
- A stacked first-block `+` (`- - +`, `- > +`) takes its follower only at column 0, its line's column or its quote's column (#582).
- A first-block `+` in a footnote or description attaches the next flush-left block, and a following list stays at document level (#580).
- A quote-prefixed `+` reads like its unquoted twin, also after a blank quote line (`> - a` / `>` / `> +` / `> b` keeps `b` in the item), and a dangling `+` or one inside a fence's payload stays text (#584).
- A `> +` after a nested quote line attaches the next block at that quote level, also inside a list item, and a `+` after a footnote or description that a blank line ended stays text (#590).
- `+` lines in quoted lists, nested quotes and quoted footnotes parse without error nodes, and a refused `+` keeps the next line from closing its paragraph (#591).
- A `+` at the content column of a quoted item (`> - > a` / `>   +` / `>   b`) attaches the next block inside that item's quote, and a refused `+` under nested quotes (`> > q` / `  +` / `  b`) stays text in the quoted paragraph (#593).
- A paragraph in a nested quote continues on a line with fewer `>` markers unless that line opens a block (`> > q` / `> r`), and a quote inside a quoted item continues past the item's indentation (#595).
- The 39 `+` shapes where carve-js and carve-rs disagree follow the spec model: a quote-prefixed `+` short of a nested quote attaches one quote past its prefix, a footnote on a quoted item's marker line takes the `+` follower, and a `+` after a blank quote line attaches inside the nested item (#597, markup-carve/carve#3528).
- A `+` followed by a quoted list (`- > a` / `  +` / `  > - b`) parses without an error tree, and every `>` of a follower after an unprefixed `+` opens the attached quote (#599, #601).
- Each quote marker in a nested container is matched at its own column, so indentation no longer stands in for a `>` (#574).
- List and fence ownership is read at the tab-expanded column, and a list marker past a description's marker column no longer folds into the description (#578).
- A valueless include option such as `{{ src/a.js @code }}` parses as `include_option` and gets the option highlight; its `value` field is optional in `node-types.json` (#572).

### Improved

- The continuation marker `+` is captured as `@operator` instead of `@markup.list`, so themes can tell it from a list marker (#577).
- `{table}` above a CSV or TSV code include (`{{ data.csv @code:csv }}`) is colored as a reserved attribute, as it is above a CSV or TSV fence (#586).

## [0.1.10] - 2026-10-18

This release follows the Carve 0.1.10 corpus and adds CSV and TSV fenced tables to the parser and editor queries.

### Fixed

- Parse empty link and image destinations, their titles, and bare reference definitions (#559).
- Match combined delimiter and grapheme boundaries, nested block attributes, and quoted container ownership (#563).
- Keep a shifted fence after a nested item in its quoted div (#563).
- Keep outer inline delimiters outside autolinks, cross-references, and balanced link brackets (#568).
- Recover from parse errors in six lone-CR inputs with the same tree as their LF and CRLF forms (#566, #568).

### Improved

- Parse attributed CSV and TSV fences as `table` nodes with `language` and `code` fields, at top level and inside quotes, lists, and divs; they were code blocks before (#563).
- Color reserved `kbd`, `abbr`, `time`, `table`, and `loose` attributes only where they apply (#564).
- Inject CSV and TSV into delimited table code and select its body as one textobject while retaining pipe table selections (#564).

## [0.1.9] - 2026-10-14

This release aligns caption, autolink, attribute, include-option, list, quote, table and nesting readings with carve-js, parses long lines in near-linear time, reads very wide fences at full width, and simplifies the editor queries.

### Fixed

- Detach a standalone caption after two blank lines, and build no caption below a colon fence other than a figure group or a fenced quote (#540).
- Recognize email autolinks such as `<a@b.com>`. An autolink body is now only a URL with a scheme or an email address, so format and control characters and scheme-less bodies stay text (#540).
- Keep the Djot quote forms `{"`, `"}`, `{'` and `'}` as text with their braces (#540).
- Read inline extensions whose name starts with an underscore, such as `:_[x]` (#540).
- Refuse tab padding inside inline and list-marker attribute blocks; a block attribute line keeps it. `{}` and `{ }` alone on a line are text. A table cell whose leading attribute block is malformed or tab-padded keeps the block as cell content (#540, #541).
- Let an abbreviation definition interrupt a paragraph. Keep an indented colon fence and a reference definition without a destination as paragraph text (#540).
- Apply the nesting cap of 200 to block quotes, lists, colon fences and footnotes together; an opener past it is paragraph text (#540, #541).
- Keep an inline attribute block on its line, and drop the Djot `%comment%` attribute item, which Carve does not have. The `comment` node type is gone (#541).
- Keep `[t][@a]` as text: a citation key cannot label a reference link (#541).
- Split a table row the way the engine does around escapes: an escaped tick opens no code run, and in `\\|` the pipe splits the cell (#528).
- End an unquoted include option value at the next `@`, so `{{ c.crv@shift:1@lines:1-2 }}` reads as two options (#533).
- Read an include option with no value, such as `{{ c.crv @k }}`, as an extra part instead of breaking the directive (#534).
- Keep `[t][@a]` as text when the bracket text holds markup too: a citation key cannot label a reference link (#544).
- Read a braced comment directly after an inline attribute block as a comment (#544).
- Join quote lines past the nesting cap into the deepest paragraph, as carve-js does (#544).
- Keep list markers and indentation past column 240 as text instead of letting their columns wrap into an ERROR (#544).
- Parse long paragraphs and lines in near-linear time. Unclosed bare openers (`*a *a ...`), unclosed link destinations (`[a](` repeated) and long unbroken words no longer rescan the rest of the paragraph or line at every opener or character (#545).
- Keep later items of a list nested in a quoted list item, including ordered lists, lists in a quote on a marker line, blank quoted lines between items, and definition lists (#539).
- Keep a comment line inside the list item it sits in at any column, and keep the line after a comment in the item where the comment retains it, instead of splitting the list (#539).
- End an unclosed code fence inside a colon container at the container's closer (#539).
- Keep the rows of a table in a footnote body in one table (#539).
- Keep a list item open across three or more blank lines when the next line continues it; a sibling marker after such a run still starts a new list (#539).
- Read a thematic-break line or a comment line inside a line block as part of its paragraph (#539).
- Parse a lone `-` before a `---` line as a paragraph and a thematic break instead of an error (#539).
- Stop the parser hanging when a line starts with a `*` that opens nothing and the next line holds an emphasis at the same column, as in `*a` followed by `/b/`. A delimiter note no longer carries over a line end, and a rejected slash close no longer emits an empty token (#547).
- Read a colon fence of 256 or more colons at its full width, so `:::...` with 256 colons opens a container instead of a paragraph. A block holding such a width takes two more bytes of scanner state (#547).
- Read a code fence of 128 or more backticks or tildes at its full width. A backtick run of 128 to 255 read as a tilde fence and never closed, and 256 read as no fence at all (#548).
- Read a comment fence of 256 or more percent signs at its full width, so it hides its body and closes only on a run of exactly its width (#549).
- Let a `+` continuation marker attach a block to a footnote body, and an attribute line after the marker attribute the attached block (#542).
- Accept a `+` table continuation row only after a body row, with a tab after the marker, inside a list item, and not across a quote it leaves; read `| - |` as a separator row (#542).
- Fold a list marker into a paragraph held by a quote or div inside a list item, and an unmarked opener past the item's content column into the quoted paragraph (#542).
- Fold a block-opener line between a list item's marker and content columns into the item's paragraph (#542).
- Read a `:` followed only by whitespace as term text, and an empty `:: ` in a description body as description text (#542).
- Nest a second ordered marker on the same line (`1. 1. x`, `a) a) x`) instead of producing an error (#546).
- Count a blank line taken by a paragraph's end toward a list's blank-line run, so two blank lines after a closed fence no longer split the list (#546).
- Read headings, quotes, fences and tables inside a line block as text (#546).
- Read a `+` at the content column of the item holding the open paragraph as text, and let a `+` before an indented line attach nothing (#546).
- Keep a braced span open across a bracket that holds its closer, as in `{*a [x *}] b*}`; the closer is bracket content when the bracket closes (#553).
- Read an explicitly delimited row of blank cells, `||` and `| |` included, as a table row (#551).
- Read `---` directly over `---` as empty frontmatter (#551).
- Keep a comment at a list item's content column from retaining the line below it, and let a description body keep a below-column comment as a list item does (#551).
- Read a tab inside a block attribute line, or after a definition's `]:`, as text, and a destination starting with Unicode whitespace as no definition (#551).
- Let a list item that hosts a div collect a definition written past the div's content column (#551).
- Keep a closed container on a quoted marker line, and a definition list there, from turning the lines below into errors (#551).
- Let a braced emphasis span open a child of its own kind, as in `{*a {*b*} c*}` and `*a {*b*} c*`; the empty `{**}` stays text. An enclosing braced closer inside an inline extension's payload is content unless an unterminated code run reaches it (#551).
- Read the remaining spec 0.1.9 readings as carve-js 0.1.11 does: a description body keeps no line below its column, a fence or heading past a quoted div's column opens in it, `>  - a` opens a list, a tab is part of a cross-reference id, and `|{#x}|` is a table row (#555, #556).

### Changed

- Inject YAML into frontmatter without a language, and the `comment` language into `%%`, `%%%` and `{% %}` comments. `TODO`, `NOTE` and `FIXME` in prose are no longer highlighted, a description body is no longer italic, and captures of list markers the grammar never builds are removed (#540).
- Move the spec pin to the 0.1.9 tag (`5484177a`) and the engine oracle to carve-js 0.1.11 (#551, #555).

## [0.1.8] - 2026-10-05

This release fixes formatting boundaries and incremental parsing, recovers named containers with invalid metadata, and updates the spec corpus and engine oracle together.

### Changed

- Move the spec pin from `39076d7d` to `05794807` and the engine oracle from `23204e89` to `4f6a81f8`. Validation covers 2,215 documents in 545 categories. This untagged spec revision includes table-body positional metadata (#493, #502).

### Fixed

- End caption markup before a following block opener, including closers hidden in code or comments. Keep indented lookalikes as caption content and reparse literal markers when edits remove the opener (#508).
- Reject a table-looking line with an unfinished code run after its final pipe (#508).
- Preserve literal nested braces inside attributed spans and keep bare formatting within its owning bracket (#494).
- Keep formatting inside its bracket, extension, table cell or heading. Literal combined markers produce consistent trees after edits; caption spans can continue onto another line (#503, #504).
- Recover named containers when their remaining metadata is invalid, preserving their children. Task checkboxes respect their item indentation (#503).
- Pair brackets around code and closed comments when qualifying links and attributed spans. Preserve nested literal braces and table continuation boundaries (#496).
- Avoid repeated column rescans in attributed table cells and malformed combined openers. Rows and separators support 256 or more cells. Malformed runs with brackets, braces, verbatim text or escapes retain table boundaries. Scanner and lexer work are checked through 16,384 repetitions (#498, #492).
- Read unquoted attribute values using the spec exclusion class, including commas, dots, colons, slashes and opening braces (#502).
- End an inline extension payload at the first raw `]`, including brackets inside nested extension markers, code, comments, escapes and attributes (#510).
- Stop an inline extension qualifying across sibling list items, blank quote lines or an enclosing forced-span closer; a missing `]` leaves the marker literal (#512).
- Fold a flush-left fence run with no closer into a description body, including below a closed nested fence (#515).
- Let a class shorthand and an include section selector start with a digit, in both the spaced and adjacent spellings (#518, #520).
- Keep an id shorthand literal when it starts with a hyphen or runs into another item with no attribute boundary, so it reads as paragraph text instead of an attribute block or an error (#522, #524).
- Read an include option that butts directly onto the path or the section selector (#525).

## [0.1.7] - 2026-09-30

### Fixed

- A construct on the document's last line completes when that line carries no
  terminator, and the containers holding it close with it. Every line ending used
  to require a real newline, so a fence, a caption, a definition, a thematic break
  or an attribute line at the end of an unterminated document parsed to an error,
  which is the state of a buffer between two keystrokes. Table and separator rows
  finish at the input as well, and an unfinished cell stays paragraph text. No
  document in the pinned corpus now fails for want of its terminator
  (#464, #466, #468, #471, #476).
- A `+` is a continuation marker only at a marker column. At column 1 or 3 it is
  lazy text of the paragraph above (#470).
- Fences, footnotes and lists respect a quote's boundary: a fence opens at the
  host content column, nested notes and lists close when the quote ends, and
  opaque quote bands and quoted table rows keep their extent (#474, #480).
- Definition terms are recognized inside description bodies and on marker lines.
  An indented heading or reference definition folds into the term text, a sibling
  list stays in the enclosing description, and a closed fenced comment stays in
  the term across its blank lines (#473, #478).
- Links, spans and brackets keep their scopes. Brackets and wrapped quoted titles
  stay inside the enclosing span, a forced span stops at its bracket, and
  formatting, links, mentions, tags, captions and image alt text survive inside
  attributed spans and after a literal bracket prefix
  (#475, #477, #479, #482, #483).
- Marker-line tables, thematic breaks, colon fences and numeric admonition kinds
  are recognized, an escaped row-closing pipe stays content, and code and comment
  fences stay within their owning list, description or quote (#484).
- A `%%` comment inside a forced span, or the combined `/*...*/` token, ends at
  that construct's own closer instead of running to the end of the line
  (markup-carve/carve#2170, #431).
- Malformed input no longer makes the scanner work without bound. Unfinished
  bracket runs, alternating openers and incomplete combined markers are bounded,
  and a cached reading applies only to the line and span it was taken from, so an
  editor stays responsive while text is half-written. Over 1,024 unfinished
  `[[a. ` fragments, scanner advances fall from 13,124,099 to 10,243 and runtime
  lexer advances from 23,628,295 to 10,248. Some malformed inputs that interleave
  rich markup still take quadratic lexer work, so this bounds the tested families
  rather than every input (#486, #488, #489).

### Added

- Fold captures for blockquotes, definition lists, tables, footnotes, frontmatter
  and fenced comments, plus definition, extension and comment text objects and
  container context captures (#469).

### Changed

- The grammar reads every construct in the Carve 0.1.7 specification: all 536
  corpus categories and 2,200 documents parse with no recorded block or inline
  reading gap left, where earlier releases carried a list of known gaps
  (#459, #469, #482, #483, #484, #486, #488, #489).

## [0.1.6] - 2026-09-22

### Added

- A `{{ path }}` include directive is its own `include_directive` node, with its
  parts as named children: `include_path`, `include_section` and an
  `include_option` per slot (each with `name` and `value` fields). It used to
  shred into the constructs its own selector looks like, so
  `{{ ch.crv #intro }}` colored `#intro` as a tag (markup-carve/carve#291,
  PART 9 section 19, #285).
- Release artifacts now include `tree-sitter-carve.wasm` for browser use with
  `web-tree-sitter`. The npm package carries the same file, and CI checks it
  against the corpus and the packaged highlight query on versions 0.22.6 and
  0.27.0 (#420).

### Fixed

- A braced opener is decided in the scanner instead of racing two readings, so
  the leftmost opener wins and an opener of a kind already open in that braced
  scope is content: `{/a *b {/c/}*/}` is one emphasis where it was two
  (markup-carve/carve#2090, #326).
- An inline span covers the text it is meant to cover. A span closes only on its
  own marker form, so `{/a/b/}` is one emphasis over `a/b`; a bare marker inside
  a braced span of its own kind is content; a bare span cannot outlive the
  braced span it opens in; and the `-` before a braced delete's `}` belongs to
  the closer, so `{---}` is a delete over `-` and not an en dash (#327).
- A bare delimiter is decided by the character behind it, including at the
  start of a line. A marker glued to the word after it closes nothing, a
  delimiter directly behind a bare closer of its own kind neither opens nor
  closes, and `**a**` at column 0 stays literal. A forced opener of an open kind
  is literal, so `a{*{*x*}*}b` builds one strong and `{*a {/b {*c*} d/} e*}`
  builds strong over emphasis over strong (markup-carve/carve#2090, #348,
  #366).
- `/**/` and `/* */` are an emphasis over the asterisks between the slashes;
  an empty bold-italic opener no longer takes the slash (#354).
- A bare opener followed by `#` and a space opens, so `a *# x* b` is a strong
  over `# x`. A heading probe that could not open a heading consumed the `#`
  first (#361).
- An inline attribute attaches to an element, not to the text beside it, so
  `y{.c}` is literal braces and a backtick inside a stray brace run opens its
  code span again. An empty bracket run followed by an attribute block is a
  span, `[]{.c}`, and adjacent block attributes on one line apply together to
  the block below (#358, #365).
- Two attribute items need a separator. A class, an id and a `key=value` end at
  the same boundary, so `[x]{#i.c}` is literal braces around one tag and
  `[c]{.sm:hover}` is text (PART 9 section 15, #351).
- A braced comment opens wherever its brace is, so `a{% c %} b` and
  `*b*{% c %} x` remove the comment instead of keeping it as text (#364).
- An unterminated code span inside a braced span ends at that span's closer, so
  `` {~`a~>b~} `` is one strikethrough over the code span `a~>b`
  (markup-carve/carve#2092, #315).
- A substitution's halves are inline content split at a top-level arrow; an
  arrow inside a code span, a math run, an inline literal or a comment, or
  behind a backslash, is content (markup-carve/carve#2092, #311).
- Speculative verbatim lookahead leaves nothing behind. It no longer moves the
  lone-carriage-return column state or the lexer's marked token end, and it
  stops at a table row's closing pipe as the content scanner does (#319).
- An unterminated `{~` no longer traps the parser. The substitution branch sat
  above the scanner's `ERROR` check, where every symbol reads as valid, so each
  recovery step pushed another entry and emitted another zero-width token
  without consuming input; one 14-byte document reached 9.6 GB before it was
  killed, and now parses in under a millisecond (#321, #324).
- An inline link's tail parses as a destination and an optional title, so
  `[t](/u "T")` keeps the quoted run out of the destination and `[x](a b)`
  stays paragraph text (#310).
- An empty destination is no link, so `[x]()` and `![x]()` stay paragraph text
  where they parsed to a top-level `ERROR`, and a destination opens on a
  character of its own rather than on a space (markup-carve/carve#2070, #305).
- A link destination stays opaque while an enclosing span scans for its own
  delimiters, so a slash inside a destination no longer closes an emphasis
  around it (#297).
- The slots and names that carry inline content read it. A tag or mention name
  takes an internal dot and a marker glued to its end opens nothing, so
  `#release-1.0` is one name and `#i#j` is one tag over `#i`; a caption, an
  admonition title and an inline extension's bracket build the spans they
  render (#330).
- A reference label is a character run that ends at the first `]`, with no
  inline content, no escape and no verbatim exception. `[*bold*]: /x` builds no
  strong, a label beginning with an at sign is no label, and a bracket inside
  ticks ends the label (#330, #356, #362).
- A footnote or reference definition interrupts the paragraph above it, so a
  definition written directly under a paragraph line is collected instead of
  read as more of that paragraph. Inside a list item it interrupts at or past
  the item's content column (PART 9 section 10 I5, #333, #383).
- A definition on a list marker's line opens, for bullet, ordered, term and
  description markers alike, so `- [^f]: x` and `1. [^f]: x` are collected
  instead of read as references (#355, #376).
- A definition inside a container is collected where the language collects it:
  a description or footnote body collects one written past its div's column, a
  list item outside a quote collects one on an unmarked line at its content
  column, and one at a quoted item's content column stays in the item. A
  definition at an indented div's content column no longer parses to `ERROR`
  (#386, #387, #389).
- Each term and description in a definition list reports its own content
  column, where every item after the first was measured against the column of
  whichever opened the list. A definition written under a description is
  collected at the description's column (#372, #377).
- A bare inline opener no longer pairs with a marker in the next table cell, so
  the row keeps its cell split (#329).
- A table cell takes its attribute block after the kind and alignment markers,
  so `|{#x} a |` puts an id on the cell instead of a tag inside it, and a row
  attribute is validated where the row opens, so `| a | b |{.a:b}` is a
  paragraph (PART 9 section 5 T11, #343, #351).
- A `%%` comment in a table cell ends at the cell's pipe instead of taking the
  row's closing pipes and landing in `ERROR` (#371).
- Block math outranks the inline verbatim it shares its backticks with, so
  `` $$`E = mc^2` `` is a display equation and a caption one blank line below
  attaches to it (#332).
- A colon fence nested inside a description body or a footnote body parses
  instead of landing in `ERROR`, measured against the column its opener
  established; a bare `:::` with no body opens an empty container
  (markup-carve/carve#1970, #282).
- A description list's body has its own content column, so a block opener
  inside it interrupts the paragraph above it: `:: term` / `:  definition` /
  `   # H` builds the heading (#342).
- A definition list opened on a description's marker line nests inside that
  description instead of parsing to `ERROR` (#378).
- A padded bullet's content column is after its whole space run. Under
  `-   lead`, a marker at column 2 is text in the item and not a nested list,
  and a heading, quote, fence or list after the padding (`-   # H`) opens
  (#384, #391).
- A heading at or past a list item's content column opens in the item, and a
  fence opened past that column closes at its own column (#393, #397).
- A fence written on a list marker's line opens a code block in the item (#346).
- An unmarked line indented under a quote is lazy continuation, so `> x` over
  `  # H` is one quoted paragraph instead of a quote cut short (#375).
- A block quote opens only at its container's margin, so an indented `>` after
  a paragraph is text (#398).
- A code fence or raw block inside a block quote closes at its quoted closer,
  including where the quote ends right after it, so the lines that follow are
  no longer code (#400, #402, #418).
- A closed code fence on a quoted line interrupts the quoted paragraph above
  it, and a closed `~~~` fence interrupts a paragraph at all, where only a
  backtick fence did before (#404).
- A code fence in a list item inside a block quote builds a code block instead
  of an inline verbatim span (#406).
- A line short of a list item's content column ends a fence open in that item,
  and the item with it, inside a block quote or not (#401, #409).
- A div in a list item inside a block quote ends or folds at a quoted line
  short of the item's column as it does outside a quote: with a paragraph open
  the line folds into it, otherwise the div and the item end. A marked line
  also ends a list attached by `+` inside a quote, whatever its length (#414).
- A lone carriage return keeps the scanner's column base in step, so a
  construct below a line ended by one reads as it does under LF. A comment
  line hands its terminator to the scanner, and every token end records the
  base it was marked with: `text` then a fenced block, ended by lone carriage
  returns, builds a paragraph and a code block where it built `ERROR` (#369,
  #373).
- A quoted include option value is one value, a `}}` pair inside it included,
  and an unterminated quote opens no run (#288, #292).
- The include directive's dynamic precedence fits the `int16_t` tree-sitter
  stores it in. It wrapped, which printed 18 `-Woverflow` warnings in every
  compile of `src/parser.c` and let a directive of 170 or more tag parts shred
  into tags; the limit is now 299 (#388).
- The block-quote marker scan starts its end-of-line flag at `false` instead of
  reading whatever the caller's stack slot held. It changes no reading in this
  build, but `src/scanner.c` ships as source, and a consumer's compiler can lay
  out that frame differently and lose a definition line, a nested quote, a
  table or a comment (#325).
- The scanner's compile-time checks no longer use `_Static_assert`, a C11
  keyword MSVC does not accept in its default C mode. It mis-parsed the rest of
  the statement and failed the Windows prebuild and the cp38-win32 wheel leg,
  so the first 0.1.6 tag produced no Windows artifacts (#449).
- A block attribute line is recognized at or past a list marker's own content
  column and interrupts an open paragraph, and a wrapped continuation line
  needs only some indentation rather than exactly one column past the brace:
  `- {#h}` over `  # h` attaches the attribute instead of reading `#h` as a
  tag, and `q` over `{.k}` ends the paragraph before the block (PART 9
  section 15, #421).
- A `+`-attached code fence keeps its blank lines as fence body instead of
  ending the attachment, so a blank line inside an attached fence under a list
  item or a description body stays fence content, and only the blank line
  after the fence ends it (#424).
- An unclosed code span ends at the line that ends its paragraph instead of
  running past it, so a heading, a quote, a description marker or a div's
  closer below an open backtick run is read as its own construct rather than
  span content (#425).
- An attribute block placed directly after an inline element attaches to that
  element instead of building a tag from its brace: `:widget[x]{#i}`,
  `[t](/u){#b}` and `*b*{#i}` resolve a scanner tie between the two readings
  (#426).
- A delimiter glued to a word is decided the same way whether that word opens
  a paragraph, follows a quote or list marker, or follows a table cell's pipe:
  `a/_y_`, `- a/b/` and `| a*b* |` keep the delimiter literal instead of
  opening a span over the second word (#428, #439).
- An unterminated code fence opened on a nested item's lead line inside a
  description body owns the rest of the body, so flush-left and fence-shaped
  lines below it stay fence content instead of ending the item and the fence
  (#429).
- A braced strong, emphasis, underline or strikethrough may hold nothing but
  whitespace: `{* *}`, `{/ /}` and `{~ ~}` now build their element instead of
  an ERROR node (#432).
- A balanced bracket pair inside link or image text is read as literal instead
  of competing to close the enclosing span, so `[t[z]](/u)` and
  `![t[z]](/i.png)` build a link and an image again (#422, #433).
- A code fence opened in a description body keeps a line short of the body's
  column as fence content, unless a blank line precedes it or the line would
  interrupt a paragraph, so a plain short line stays fence content instead of
  ending the body (#430, #438).
- A code run left open at a table row's closing pipe carries on into a
  following `+` continuation row for a one-cell row, closing on the
  continuation row's own pipes as content (#440).
- Inline markup left open at a one-cell row's closing pipe carries into its `+`
  continuation row, so `| a *b |` over `+ c* |` is one strong over `b c` where
  no element could reach past the row join. A continuation row must carry the
  row's own block-quote depth to join at all (#437, #448).
- An unclosed code span is read one line at a time instead of as a single
  token, so a fence with a closer below the span now interrupts it instead of
  being swallowed as span content (#427, #442).
- A wrapped block attribute is read through repeated quote markers on its
  continuation lines instead of only the first one (#443).
- A comment-only line inside a code span that is read across a line block
  (`:::` with a `|` marker) is stripped instead of kept as literal span
  content; a comment beside real content on the same line is unaffected
  (#444).
- A bare `%%` comment opener ends an open paragraph the same way a
  `%%%`-or-longer fence does, so a code span or an ordinary paragraph above a
  bare comment line no longer swallows it as content (#441, #445).
- A bracket or a strong delimiter that opens with no matching closer ahead is
  refused instead of staying open for the rest of the paragraph, so
  `[x *y [z](/u)* b` and `*[t [z]* w](/u)` no longer let an unclosable branch
  crowd out the parse GLR needs for the shape that does close (#435, #436,
  #446).

### Changed

- The spec corpus pin moves from carve `1b27b68` to the 0.1.6 tag `5863d1d8`:
  1,685 to 1,740 documents and 459 to 473 categories, every category
  classified. `underAcceptance` falls from 69 to 31 documents and
  `lineTerminatorGaps` from 36 to 1, with no document in either newly recorded
  (#314).
- Two node shapes a query could match are gone. `link_label` is a leaf with no
  `attribute` field and no inline children, since a reference label is a
  character run; and the anonymous `"/*"` token is gone, since the scanner now
  decides a bold-italic opener (#330, #354, #356, #362).

## [0.1.5] - 2026-09-07

### Fixed

- A row whose every cell is blank remains paragraph text. This now includes
  multi-cell whitespace-only rows and a header-only row such as `|= |`, while
  rows carrying alignment, attributes or any cell content remain tables
  (markup-carve/carve#1950).
- Fenced block quotes count as block quotes in the under-acceptance gate. The
  source grammar intentionally represents `::: >` as a `div` carrying a
  `block_quote_fence_marker`; the gate no longer reports that alternate source
  model as a missing marker quote.

- The colon fence's sigil family is highlighted: the `|` of a line block, the
  `>` of a fenced block quote and the `\` of a local hard-break block each
  take `punctuation.special`, as every other marker node in
  `queries/highlights.scm` already did. All three were unpainted.
- A blank line ends a `+`-attached block, so a table below one no longer lands
  in an `ERROR` node. The scanner kept the list-continuation flag set after the
  attached block finished, and the rule that holds an item open for an indent-0
  `|` line - which a multi-row attached table needs - was reached for any `|`
  line at all (#279).

### Changed

- The spec corpus pin moves from carve `549f2a5` to `1b27b68`: 1,545 to 1,685
  documents and 442 to 459 categories. Every new category is classified; five
  documents expose three existing nested definition/container limitations and
  are recorded explicitly rather than failing as unclassified input.
- The engine oracle moves from the published 0.1.4 package to immutable
  carve-js revision `9e5319f2`. The under-acceptance population and 26 newly
  visible gaps are ratcheted to that revision, including authored content
  columns after item attributes and block openers inside description bodies.

## [0.1.4] - 2026-08-27

### Added

- A cross-reference with auto text is its own `auto_text_link` node, captured as
  `markup.link`. It used to parse as an `autolink`, so editors colored a
  crossref as a web address (#245, markup-carve/carve-grammars#311).
- The local hard-break block's type token is a `local_hard_break_marker` node,
  as the line block's bar already was. A `hardbreaks` div and a plain `:::` div
  are distinguishable by node name for the first time (#245).
- A bare `::: figure` opener carries its own `figure_group_marker` node, so a
  composite figure group is a node name rather than a wildcard chain in a
  highlight query. Groups do not nest at any depth, and a nested bare opener is
  an admonition in the tree (#245, markup-carve/carve-grammars#284).
- An editorial comment is a structured node with a `content` field instead of a
  single anonymous token, so a query can capture the comment body on its own
  (#250).

### Fixed

- A container opener carrying trailing whitespace opens its block instead of
  producing an ERROR node over the rest of the document. All four opener forms
  were affected, in both the space and the tab spelling (#245).
- An EMPTY braced pair is literal text, not an ERROR over the whole line:
  `{//}`, `{**}`, `{__}`, `{~~}`, `{^^}`, `{,,}`, `{==}`, `{++}` and `{##}`
  (#247, markup-carve/carve#1447).
- Either half of a substitution may be empty, so `{~a~>~}`, `{~~>b~}` and
  `{~~>~}` build the construct (#247, markup-carve/carve#1447).
- A NUL byte and a lone vertical tab are content, not an ERROR inside the
  paragraph holding them (#247).
- A bare boolean attribute may not start with `_`: `{_x_}` is a forced
  underline and `{_foo}` is text, where both were swallowed as attribute lines
  that render nothing (#247, markup-carve/carve#1450).
- A table row survives an unclosed verbatim-family run in a cell, which is
  closed by the row's own closing pipe. Both the plain `` ` `` and the
  `!`-prefixed spelling reach it (#247, markup-carve/carve#1284,
  markup-carve/carve#1293, markup-carve/carve#1466).
- An unclosed braced span falls back to literal text instead of an ERROR:
  `{/`, `{_` and `{~` gained the fallback branch `{*` already had (#247).
- An editorial comment written across a line break is one comment, so the
  markup inside its body stays inert. The body may span the soft line breaks
  inside one paragraph and ends at a blank line, and a block quote's or list
  item's prefix no longer lands in it (#250).
- A fence opener carrying an info string admits trailing whitespace instead of
  returning an ERROR node over the rest of the document, with the whole body
  parsed as live prose. Every info-string shape reaches it: the language, the
  quoted header, the label, both raw spellings and the tilde fence (#248).
- A closing fence run indented past its opener is code content rather than a
  delimiter, which is what lets an indented fence line stand as sample text
  inside a fence (#248).
- A braced comment's body may hold a lone `%` and a lone `}`, ending only at
  the two-character closer. It shared the attribute comment's rule, so a body
  carrying either character built no comment at all and the markup inside it
  stayed live (#248, markup-carve/carve-grammars#312).
- An editorial comment's body may hold a `#` that does not close it, so
  `{# renumber #4 #}` is one comment (#248,
  markup-carve/carve-grammars#320).

### Changed

- BREAKING: the `{% ... %}` node is renamed from `inline_comment` to
  `braced_comment`, the name the spec grammar gives that construct; the
  `%%`-to-end-of-line form keeps `trailing_comment`. The old name belonged to
  the other construct, so a consumer reading node names got a false answer
  about which comment it had. Queries naming `inline_comment` need updating
  (#245, markup-carve/carve-grammars#311).
- BREAKING: the colon fence's type word is an `admonition_type` node held in a
  `type` field, renamed from `class_name` in a `class` field. Any word after
  the separator opens an admonition and a generic div is the opener with no
  word at all, while `class_name` names a different construct that keeps it:
  the dotted class inside an attribute block. Queries and field lookups naming
  `class_name`, or the `class` field on a `:::` opener, need updating (#245,
  markup-carve/carve-grammars#284).

## [0.1.3] - 2026-08-18

### Added

- Tilde code and raw fences parse with the same width, metadata, container and
  interruption rules as backtick fences. A closer must use the opener's fence
  character and may be wider than it (#225).
- Semantic language attributes: `{:TAG}` and `{:}` parse in inline and block
  attribute lists, with the structural subtag envelope enforced in the block
  scanner and a dedicated highlighted node (#191).
- An inline note, `^[content]`, is a construct: an `inline_note` node with a
  `content` field captured as `markup.link.label`. Its content recognizes no
  note and no footnote reference, and an empty or whitespace-only note stays a
  literal caret and bracket run (#199). Known gap, pinned in
  `test/corpus/carve.txt`: a note whose content holds a bracket run that forms
  no span ends at that run's `]` (corpus 309).
- A bare `::: figure` opener highlights as a composite figure - `class_name`
  captures `@type.builtin` rather than the generic `@type`, and an opener
  carrying a title or a `[label]` keeps `@type` (#197, markup-carve/carve#1215).
- Node-addon and CLI parse parity is a CI invariant, with the grammar battery
  pinned to a source revision (#224).

### Fixed

- A quote on a list item's marker line keeps the rest of that line instead of
  building an empty quote and ejecting the content out of the list (#220).
- Table continuation rows stay inside block quotes and definition-list
  prefixes, headings are recognized at an active container's content column,
  and a link reference identifier stays on one physical line (#224).
- A language tag has one spelling, so `[x]{:fr}` forms a span like every other
  attribute kind and a malformed tag stays literal (#194).
- A span's attribute list must be adjacent to the bracket it qualifies; a span
  no longer reaches across a lone-CR blank line to take the next line's block
  attribute list (#196).

### Changed

- The spec corpus pin moves from carve `c19d1a4` to the `22f7f47` freeze:
  892 to 1259 documents, 288 to 365 categories, each added category classified
  rather than regenerated (#206, #213, #221).
- The engine oracle behind `scripts/under-acceptance.mjs` moves to carve-js
  `2dc3232e`, 200 commits forward from a pin that predated the 0.1.3 engine
  release, so the recorded gaps describe an engine somebody ships (#215, #222).
- Under-acceptance is ratcheted against the exact compared document and node
  population, so corpus or node-mapping drift cannot silently shrink the sweep
  (#224). Over this release the ledger moved 28 to 40 recorded gaps - 21 in,
  9 out - and the line-terminator ledger 18 to 34 - 17 in, 1 out - against a
  corpus that grew by 367 documents.
- The four short-run corpus floors move from 400 to 1000 documents. A floor set
  at a third of the population caught an uninitialized submodule and nothing
  else, so a half-lost checkout ran at 600 documents and reported a clean pass
  (#207).
## [0.1.2] - 2026-08-10

### Fixed

- **A fence opener's separator and its metadata slots are spaces** (spec:
  `resources/grammar.ebnf`, PART 7 MARKER SEPARATORS AND PADDING SLOTS, with
  markup-carve/carve#907 and markup-carve/carve#912 settling the two roles and
  their cardinality). A tab in any of them makes the whole line prose, and a
  code fence's own `[space]` slot takes exactly one space where the two slots
  inside its info string take a run. So ``` ```<SP><SP>php ```,
  ``` ```<TAB>js ```, ``` ```js<TAB>"T" ```, `::: note<TAB>"Title"` and
  `---<SP><SP>yaml` open nothing and stay paragraphs; ``` ```js "T" [L] ```,
  `::: note "T" [L]` and `--- yaml` are unchanged. Trailing whitespace after the
  last token on an opener line still takes both spellings and any width.
- **A colon fence opener is decided by its whole line.** `::: note zzz`,
  `::: note {.x}`, `::: | x` and `::: note [L] "T"` produced an ERROR node; they
  are ordinary paragraphs, as every engine renders them. The opener now models
  the type word, an optional quoted title, an optional `[label]` and the end of
  the line, and declines the block when the line does not match.
- **A reference definition ends where its last modeled token does** (spec:
  markup-carve/carve#911, ANCHORED AT END OF LINE). `[a]: /u zzz`,
  `[a]: /u<TAB>{.c}`, `[a]: /u<SP><SP>{.c}` and `[r]: a b c` were parsed as
  definitions, which render nothing - so their visible source text had no node
  behind it, and a `[a][]` below them was highlighted as a reference that
  resolves. They are paragraphs. `[a]:` plus two spaces plus `/u` is still a
  definition, `[a]: /u` with a trailing space or tab is still a definition, and
  `[r]:` with no destination still parses as one. A definition's trailing
  attribute block is now a `link_reference_attributes` node rather than
  `ignored_text`.

- **A lone carriage return is a line ending** (spec: `resources/grammar.ebnf`,
  `newline = '\n' | '\r\n' | '\r'`, named rather than restated by PART 0's
  INPUT paragraph). Only two of the three spellings ended a line here: the
  scanner's `advance` skipped a `\r` wherever it met one, which is what made
  CRLF work, and which left a document written with lone carriage returns with
  no terminators at all - `# Title` + CR + `a` + CR + `b` was ONE heading
  spanning the whole file. All three spellings now parse to the same tree: over
  the 672 corpus documents written out in each of the three, 428 parsed
  differently before and 16 still do. Those 16 are recorded in
  `test/coverage.json`; they are reference definitions, attribute blocks and
  trailing blocks inside list items, whose probes read a column that tree-sitter
  only resets on `\n`. One shape outside the corpus is in the same family and
  named in `grammar.js`: a `%%` comment line ended by a lone carriage return
  consumes its own terminator in the internal lexer, so an INDENTED construct
  below it can be misread.
- **A trailing block stays inside its list item in a CRLF document.** Found
  while making the above safe: `- a` / blank / `  {.c}` / blank / `  b` put the
  last paragraph outside the item under CRLF, and parsed correctly under LF.
  Every corpus fixture is normalized to LF, so nothing could see it.
- **A tab does not satisfy the colon-fence separator** (spec:
  `resources/grammar.ebnf`, PART 7 MARKER SEPARATORS AND PADDING SLOTS,
  normative since markup-carve/carve#886: "the whitespace that stands between a
  marker and the token that SELECTS which construct the line opens ... is
  spelled `space`, and a tab never satisfies it"). The colon fence has ONE
  separator slot and all four openers share it, so `:::` followed by a tab now
  opens nothing at all: `:::` + TAB + `note` is the same paragraph `:::note`
  already was, and so are the line block's `|`, the local hard-break block's
  backslash, a custom type word, and the labelled div's `[label]` - `div_open`
  merely makes the slot OPTIONAL, which is a different property from a different
  role, so `:::[First]` still opens glued and `::: [First]` still opens spaced.
  A mixed run counts as a tab: `::: ` + TAB + `note` opens nothing either. How
  MANY separator characters the slot takes is a separate question and is
  unchanged. The `"title"` and `[label]` slots on the admonition opener are the
  other role - the type word has already decided the block, so they are PADDING
  and a tab is still legal there: `::: note` + TAB + `"T"` is an admonition with
  a title, and narrowing them along with the separator is the blanket sweep the
  spec section warns against. A whitespace-only tail is trailing whitespace
  rather than a separator, so a fence with a trailing tab is still the bare
  fence it was and still opens and still closes. The CODE fence is untouched:
  markup-carve/carve#886 leaves it out by name, `code_fence_info` still spells
  its metadata slots `space+`, and a tab before the info string still opens a
  code block. Of 455 colon-fence and code-fence shapes across five container
  contexts, 144 changed and every one of them is a tab-separated opener becoming
  the paragraph the spec says it is; no shape gained a block, none newly errored,
  no code-fence shape moved, and no shape whose separator holds no tab moved. The
  largest single swing is a tab-separated opener after a paragraph, which used to
  be paragraph + div and is now one paragraph, because a malformed fence leaves
  the paragraph expecting a closer (PART 9 §12). An indented fence inside a list
  item is unchanged, for the unrelated reason that it opens nothing at any indent
  already. The four implementations still accept the tab and are being corrected
  separately (markup-carve/carve-js#786, markup-carve/carve-php#941,
  markup-carve/carve-rs#712), so this grammar is ahead of them until they land.
- **A heading or a fenced code block interrupts an open paragraph** (spec:
  `resources/grammar.ebnf`, PART 9 §10 I1: "a heading, a fenced code opener WITH
  a matching closer ahead ... interrupts", "at the document top level AND inside
  nested content"). The paragraph-closing test recognized a block quote, a
  `:::` fence, block math, a caption and a comment fence, but never a `#` marker
  or a ``` run, so a heading or a fence with no blank line before it folded into
  the paragraph above: `[^a]: note` over `  ``` ` over `  code` over `  ``` `
  put an inline `verbatim` span inside the footnote's paragraph where carve-js
  builds a `<pre>`, `- item` over `  # H` built no heading, and the same held at
  the top level and inside a `:::` div. Both openers now end the paragraph when
  the line sits exactly at its container's content margin - a list item's
  recorded content column, a footnote's `indent + 2`, or the document's zero -
  and a fence only when a closer follows at the opener's own column, so an
  unterminated one - and one whose only closing run is outdented or
  over-indented - still stays an inline run. A footnote's margin is a threshold rather than an exact column,
  matching both the openers' own indent test and carve-js: `[^a]: note` over
  `   ``` ` at column 3 is a `<pre>` inside the note, where `- item` over
  `   ``` ` at the same column is paragraph text. Of 1188 generated shapes
  across twelve container contexts, 80 moved onto carve-js's block count and
  none off it, with no document newly erroring; seven recorded
  under-acceptances are resolved. A LAZY line under a block quote gains from
  the same rule - `> intro` over `# H` is now a quote followed by an `<h1>`, as
  in carve-js, where it used to be one quoted paragraph - while a MARKED line
  inside a quote is unchanged: this grammar builds no heading there even with a
  blank line before it, tracked separately as
  `headings-inside-containers-are-not-wrapped`. A seven-hash line stays
  paragraph text, matching carve-js rather than this grammar's own uncapped
  opener (#112).

- **A nested block quote line is decided by its whole marker run** (spec:
  `resources/grammar.ebnf`, `blockquote = blockquote_line, {blockquote_line |
  ...}` applied to the content the outer `>` strips). The external scanner takes
  one marker per call and carries the count between calls, and the test that
  dedents out of a deeper quote read that partial count as if it were the line's
  depth. The FIRST marker of `> >` therefore decided the line at depth 1 against
  an open depth of 2 and closed the inner quote before its own marker was seen,
  so every nested quote line that no open paragraph absorbed opened a fresh
  inner quote: `> >` over `> >` built two empty inner quotes with a loose marker
  between them, `> > # h` over `> > # i` two quotes holding one heading each, and
  `> > - a` over `> > - b` two quotes holding one list each - where carve-js
  builds one inner quote in every case. The dedent now waits while another `>`
  follows on the same line. Of 106 changed documents in a nested-quote sweep, 70
  moved onto carve-js's block quote count and 2 off it (`> >` over `> >x` over
  `> >`, and the same with a tab), with no document newly erroring; depth-1
  shapes are untouched (#136).

- **A document that does not end with a newline is one paragraph again**
  (spec: `resources/grammar.ebnf`, "A paragraph is terminated by a blank line,
  an interrupting block (§10), or end of file"). Such a document parsed into one
  paragraph per character - `abcdef` with no trailing newline produced six
  `paragraph` nodes, ` x` over `tail` produced four - where every engine renders
  a single paragraph. The external scanner's end-of-input test sat at the bottom
  of the scan, after every probe had run, and read the lexer's live position; a
  probe that scanned to the end of its line and then declined leaves the lexer
  where it stopped, which in a newline-less document is end-of-input. The test
  then closed the paragraph mid-line with a zero-width token and restarted the
  run on the next character, so the split column tracked whichever probe had
  read furthest. End-of-input is now recorded at the top of the call, beside the
  newline snapshot already taken there. 33 of 125 probed newline-less shapes
  changed, every one of them by merging nodes the old scanner had split; no
  document gained a node and none newly errored (#124).

- **A block quote marker line ending in a trailing space is content-less**
  (spec: `resources/grammar.ebnf`, `blockquote_line = '>', (newline | (space,
  inline_content, newline))`). A separator space with no inline content after it
  is the bare `'>' newline` line wearing a separator, and carve-js renders `> `
  and `>` identically. The scanner read only the space and left the newline
  unread, so the marker token stopped mid-line and the quote closed before the
  next line was seen: `> ` over `> ` built two `block_quote` nodes where the
  engine builds one. Every trailing-space shape now matches its bare spelling
  exactly, including the tail rule - `> ` over `> ` over `x` is a quote and a
  sibling paragraph, `> ` over `> ` over `- b` a quote and a sibling list - and
  the same holds for CRLF line endings. A marker followed by MORE whitespace
  (`>  `, `> ` and a tab) is a separate input class and is unchanged (#130).

- **A blank line separates two block quotes** (spec:
  `resources/grammar.ebnf`, whose lazy-continuation note states that a lazy line
  continues the quote only while it is "not blank (a blank line ends the
  blockquote)"). `> a` over a blank line over `> b` parsed as ONE quote holding
  both paragraphs, where carve-js renders two `<blockquote>` elements; the same
  merge applied to every shape of the family, including the empty forms `>` over
  blank over `>` and a nested `> > a` over blank over `> b`, where every open
  quote ends and not just the innermost. A whitespace-only line separates the
  same way an empty one does. A MARKED empty line is unaffected: `> a` over `>`
  over `> b` is still one quote, since that line is not blank (#129).

- **A second content-less block quote marker joins the same empty quote**
  (spec: `resources/grammar.ebnf`, `blockquote = blockquote_line,
  {blockquote_line | ...}` over `blockquote_line = '>', (newline | ...)`). The
  bare marker line repeats, so `>` over `>` is one empty quote, and carve-js
  renders a single empty `<blockquote>` for it. The grammar had nowhere to put
  the second marker - the continuation markers live inside
  `_block_quote_content`'s repeat, behind a first real block - so a paragraph's
  own leading prefix took it instead: an ERROR when nothing followed, and a
  swallowed sibling when something did. `>` over `>` over `x` is now a quote and
  a sibling paragraph, `>` over `>` over `- b` a quote and a sibling list, the
  same rule #96 applied to the single marker (#126).

- **An indented definition term marker is paragraph text.** `:: t` written at
  column 1 opened a definition list, at the top level and inside a div alike,
  where all three engines keep the line as prose. The term branch of the scanner
  never asked what column it was on, while the div branch beside it already
  documented the rule as one "the heading marker and the definition markers
  follow". A term at a container's content column still opens the list, and a
  term continuing an open list is measured against that list's own marker column
  (#109).

- **The colon-fence opener accepts the hard-break form** (spec:
  `resources/grammar.ebnf`, `local_hard_break_block_open = colon_fence:open,
  space, backslash`). `::: \` is the local hard-break block and renders as
  `<div class="hardbreaks">`, but the opener accepted only a bare fence, a
  `[label]`, or a line-block bar / class name after a separator, so the
  backslash reached no route to a `div` and the whole block folded into a
  paragraph. The separator is required (`:::\` glued is still paragraph text)
  and the backslash must be the last thing on the line apart from trailing
  spaces (`::: \ x` and `::: \\` are still paragraph text), matching carve-js.
  Because the opener and the paragraph-closing peek share one tail test, a
  hard-break fence now also interrupts an open paragraph.

- **A lazy colon fence ends the list item a malformed one was absorbed into**
  (spec: PART 9 §12 absorption, §24 C3 content column). The absorption a
  malformed `:::` leaves behind belongs to the paragraph, so it reaches only as
  far as the container that paragraph lives in. `- item` over a flush-left
  `:::note`, `body`, `:::`, `tail` is a one-item list plus a `div` holding
  `tail` in carve-js, carve-php and carve-rs alike: the closing fence sits
  below the item's content column, where the outer context is offered it first
  and nothing there is expecting a closer. The grammar folded all five lines
  into the item, at any fence width. A fence at the item's own content column
  is unaffected and still absorbs.

- **A content-less definition marker line ends the item above it** (spec:
  `docs/examples/core.md`, MARKER REQUIRES CONTENT, settled for definition
  markers in markup-carve/carve#788). `:: t` over `:: ` over `x` is a one-term
  `<dl>` followed by a paragraph holding both remaining lines; the marker line
  is paragraph text, and being paragraph text is exactly what makes it end the
  term. The grammar folded the whole thing into the term instead, so a document
  that closes a definition list looked like one that never left it. The
  description shape (`:  `) and a content-less marker after an open description
  behave the same. A BARE `::` carries no separator, is not marker-shaped, and
  still continues the term lazily, which is what every engine does with it. The
  shape-only rule is scoped to definition lists: inside a bullet item a
  content-less `:: ` line is still lazy text, and only a colon marker carrying
  content ends the item.

- **A malformed colon fence leaves the paragraph expecting a closer** (spec:
  PART 9 §12, normative since markup-carve/carve#778). A `:::` line that is not
  a valid opener - `::: {.x}`, `::: 123`, a glued `:::note` - is paragraph text,
  and from there a bare fence at ANY width is text too, so `::: {.x}` over
  `not a div` over `:::` is ONE paragraph rather than a paragraph plus an empty
  `div`. The decision whether a colon line ends an open paragraph counted the
  colons and stopped, while the opener applied a shape test the peek did not,
  so the paragraph was cut one line early and the closing fence was then read
  as a fresh opener. Both now ask the same predicate. A bare fence still
  interrupts an ordinary paragraph, a valid opener still interrupts one that
  absorbed a malformed fence, and a fence that closes an open div is still that
  closer. Four recorded over-acceptances close with it, and `text` over
  `:::note` is now the single paragraph every engine renders instead of two.

### Changed

- **A definition's marker-to-content separator is a space** (spec: U+0020 for
  all three definition markers, carve-rs is the reference). `[a]:	/url`,
  `[a]:/url`, a bare `[a]:` and `*[HTML]:	Hyper` are ordinary paragraphs
  now, not definitions. It is the FIRST character after the colon that has to be
  a space - `[a]: 	/url` is still a definition. Nine corpus documents parse
  differently and none newly errors; six of those are `abbreviation_marker` spans
  growing by the one space now inside the token. The footnote marker already
  refused a tab and is unchanged.

- **BREAKING: a heading ends at the newline** (spec markup-carve/carve#451).
  Nothing folds into a heading any more - neither a plain line nor a same-count
  `#` line - so `## A` over `## still A` is two headings, and `# Title` with
  prose beneath is a heading plus a paragraph. The `_heading_continuation`
  external token is gone with the rule; an open heading now closes at its own
  newline whatever follows it.

## [0.1.1] - 2026-07-27

### Added

- Grammar node for the inline literal `` !`…` `` prefix, so a bang-prefixed
  verbatim span highlights as a distinct construct.

## [0.1.0] - 2026-07-15

### Added

- Initial tree-sitter grammar for Carve (grammar root for helix, zed, and
  vim-treesitter).
