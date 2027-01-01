# Cloud report: tickets 857, 858 and 862 of tree-sitter-carve

Base: `origin/main` at 5cd6038. Oracle: spec/0.2 of markup-carve/carve (1699cd0) and `@markup-carve/carve` 0.2.5 from npm. All three tickets were still open on the base. Only `src/scanner.c` and the corpus changed; `grammar.js` and `src/parser.c` did not.

**Not met:** the task asks for a generated comparison with no `ERROR` tree and no line worse than on main. `ERROR` trees fell by about 73 %, but some remain, and a few lines that had no `ERROR` on main have one now. 16 of 120,000 generated lines read worse. Details are under "Generated comparison".

## What changed

One commit per cause, each with its corpus case, in order.

| Commit | Ticket | Cause | Corpus file |
| --- | --- | --- | --- |
| Keep a mark that opened nothing out of the next table cell | 857 | the note for a failed opener was written for the character where the probe stopped, which is in the next cell, not for the opener | `next2_marks_at_cell_start.txt` |
| Close a span at a mark in parentheses that are no destination | 858 | the mark in `[](*/a` was hidden although the parentheses are no link destination; this was the `ERROR` in the second half of the ticket | `next2_unclosed_destinations.txt` |
| Keep the text of a bracket behind a mark that opened nothing | 858 | a stale bare-mark flag moved the token end of a bracket behind the text its lookahead had read | `next2_bracket_behind_unopened_mark.txt` |
| Keep marks in an extension payload from closing a span around it | found with 862 | `*a :x[b*]` opened a strong span that nothing could close | `next2_marks_in_extension_payloads.txt` |
| Close an extension at the bracket its opener pairs with | 862 | the payload search used its own pairing rules; it now uses the shared bracket search, where code and attribute blocks are atoms | `next2_extension_closers.txt` |
| Keep a mark in a footnote label from closing a span around it | found with 862 | `*a [^c*:k[a]` gave an `ERROR` tree | `next2_marks_in_footnote_labels.txt` |
| Keep a braced opener that opens nothing from closing a span before it | found with 862 | `*a{* b` became a strong span | `next2_braced_openers_without_closer.txt` |
| Read a caret at the start of an extension payload as content | found with 862 | the `[^` in `:k[^[b]]` was paired as a footnote label | `next2_caret_in_extension_payloads.txt` |

The commit for 862 changes more than 150 lines if deleted lines are counted (see "Size"). Most of them remove the old pairing loop.

## Changelog lines

- Fixed: an unclosed mark in a table cell no longer hides a span at the start of the next cell.
- Fixed: a mark inside parentheses that are no link destination can close a span.
- Fixed: a bracket behind a mark that opened nothing no longer swallows its text.
- Fixed: a mark inside an extension payload no longer closes a span around the extension.
- Fixed: an extension closes at the bracket its opener pairs with; brackets in code and in attribute values do not count.
- Fixed: a mark inside a footnote label no longer closes a span around it.
- Fixed: a braced opener without a closer, as in `*a{* b`, no longer closes a span before it.
- Fixed: a caret at the start of an extension payload no longer reads as a footnote label.

## Repro

`tree` is a small C driver over the tree-sitter runtime, built once with main's `src/` (`base`) and once with this branch (`final`). The digit is 1 if the tree holds an error. Marker nodes are left out. With the repository alone, the same trees come from:

```
printf '%s\n' '| *a |*x* |' > t.crv && npx tree-sitter parse t.crv
```

```
| *a |*x* |
  base  0 (document(table(table_row(table_cell)(table_cell))))
  final 0 (document(table(table_row(table_cell)(table_cell(strong(content))))))
| /a |/x/ |
  base  0 (document(table(table_row(table_cell)(table_cell))))
  final 0 (document(table(table_row(table_cell)(table_cell(emphasis(content))))))
| _a |_x_ |
  base  0 (document(table(table_row(table_cell)(table_cell))))
  final 0 (document(table(table_row(table_cell)(table_cell))))
:x[/] ![a *b* c]
  base  0 (document(paragraph(extension_inline(content))))
  final 0 (document(paragraph(extension_inline(content))(strong(content))))
:x[a] ![a *b* c]
  base  0 (document(paragraph(extension_inline(content))(strong(content))))
  final 0 (document(paragraph(extension_inline(content))(strong(content))))
:x[k]![*/[](*/a /
  base  1 (ERROR(extension_inline(content))(emphasis(content))(ERROR))
  final 0 (document(paragraph(extension_inline(content))(strong(content))))
:x[/]![*/[](*/a /
  base  0 (document(paragraph(extension_inline(content))))
  final 0 (document(paragraph(extension_inline(content))(strong(content))))
:x[{k="]"} x
  base  1 (document(ERROR(ERROR)))
  final 0 (document(paragraph))
:x[{k="]"}<a@b.c> x
  base  1 (document(ERROR(autolink)(ERROR)))
  final 0 (document(paragraph(autolink)))
:x[^[`]`] b
  base  1 (document(ERROR(inline_note(content(verbatim(content))))(ERROR)))
  final 0 (document(paragraph(inline_note(content(verbatim(content))))))
:x[`]` x
  base  0 (document(paragraph(extension_inline(content))))
  final 0 (document(paragraph(verbatim(content))))
*a [^c*:k[a]
  base  1 (document(ERROR(footnote_reference(footnote_marker_begin)(reference_label)(footnote_marker_end))(ERROR)))
  final 0 (document(paragraph(footnote_reference(footnote_marker_begin)(reference_label)(footnote_marker_end))))
*a{* b
  base  0 (document(paragraph(strong(content))))
  final 0 (document(paragraph))
:x[:k[^[{]}]
  base  0 (document(paragraph(extension_inline(content))))
  final 0 (document(paragraph(extension_inline(content(inline_note(content))))))
[:k[^[b]]{.c}
  base  1 (document(ERROR(extension_inline(content(inline_note(content))))(inline_attribute(args(class)))(ERROR)))
  final 0 (document(paragraph(extension_inline(content(inline_note(content))))(inline_attribute(args(class)))))
*a :x[b*]
  base  1 (document(ERROR(extension_inline(content))(ERROR)))
  final 0 (document(paragraph(extension_inline(content))))
```

## Where the result differs from the ticket

- **857, the `_` example.** `| _a |_x_ |` gives no span, and neither does `| a |_x_ |`, on main or in the engine: a bare underscore is no mark in 0.2 (C2-I-047). Nothing to fix. The same fault existed for `/` and is fixed.
- **858.** Both expected results hold.
- **862, the expected `extension_inline`.** The ticket wants an `extension_inline` for each input, closing at the first unescaped `]`. The spec decides otherwise: code is an atom (C2-I-005), a valid attribute block is an atom wherever it stands (C2-I-035), and an extension without a matching `]` is text (C2-I-094). The engine agrees. None of the three inputs gives an `ERROR` tree any more, but the trees are text, text with an autolink, and text with an inline note.
- **862, the line the ticket calls fine.** ``:x[`]` x`` gave an `extension_inline` on main. By the same clauses it is text with a code span, as in the engine.

## Expectations that changed

| File and case | Change | Rule |
| --- | --- | --- |
| `next2_code_in_inline_note.txt`, "an extension with a bracket in code keeps its reading" | the code span inside the extension is now in the tree | C2-I-005, C2-I-094 |
| `next2_far_closers.txt`, "Equal text behind every bracket of an extension" | same | C2-I-005, C2-I-094 |
| `next2_label_tail_notes.txt`, "Angle pair behind a hidden extension closer in a longer payload" | same | C2-I-005, C2-I-094 |
| `next2_unclosed_in_cells.txt`, "A mark closes behind code in a long cell" | the outer extension has no matching `]` and is text; a strong span holds the notes and the inner extension, as in the engine | C2-I-094, C2-I-087 |
| `next2_unclosed_in_cells.txt`, "A link behind a mark that opened nothing in a cell" | the outer extension no longer closes at the bracket of `[]` | C2-I-006, C2-I-094 |
| `next2_unclosed_in_cells.txt`, "A mark closes behind an inline note that is text in a long cell" | one strong span fewer; `{*` closes nothing | C2-I-060 |

Please review the last two: neither the old nor the new tree is the engine's. In the first of them the engine closes the outer extension at the far end of the payload. In the second the engine has no strong span at all.

## Tests

All on the final code (4993c9c) unless noted.

| Check | Result |
| --- | --- |
| `npm test` | exit 0. Corpus and highlight tests 1019 of 1019 (main: 1010); metadata-query passes; parser-size 10123 states; operator-runs 103 assertions; extension-angles 4 |
| `test:final-terminator` | 26 shapes pass |
| `test:binding-parity` (Node binding) | 1019 cases agree |
| `test:marker-separators` | 16 checks pass |
| `test:nesting-depth` | 25 cases pass |
| `test:bracket-growth` | exit 0 |
| `test:version-surfaces` | exit 0, 7 of 7 node tests |
| `test:editor-queries`, `test:parser-warnings` | exit 0 |
| `check-formatted`, `npm run generate` with no diff | pass; run before the last commit, which does not touch `grammar.js` |
| `test:asan` at `-O3` | 1035 documents, no finding |
| `test:asan` at `-O2` | 1034 documents, no finding; run before the last commit |
| `cargo fmt --check`, `cargo test` | pass; 19 and 1 tests |
| `tree-sitter build --wasm`, `test:wasm` | pass |
| Python binding | installs and parses one line; the repository has no Python tests; run before the last commit |

Not run:

- Go binding: `go test` stops at a missing `go.sum` entry, and `go get` for `github.com/smacker/go-tree-sitter` was refused here.
- Swift binding: no Swift toolchain here.

## Size

`src/parser.c` is unchanged: 10123 states, 22,129,358 bytes. Lines in `src/scanner.c`, per commit in the order above: +8 -13, +10 -1, +4 -12, +18 -7, +79 -176, +13 -0, +5 -0, +1 -1.

## Files of the spec repository

The grammar writes no HTML, formatted source or reports, so the syntax trees with byte ranges were compared. Of 1322 `.crv` and `.md` files one differs:

- `spec/0.2/UPGRADING.md`, row U-143: `/{/` was an emphasis in two cells and is now text. The row itself says that 0.2 writes `/{/` as text (C2-I-047, C2-I-051).

One file has an error in its tree, before and after.

## Generated comparison

40,000 short lines per set, seed 9, final code. "Right" means the same kinds of inline nodes at the same starts as the engine.

| Set | `ERROR` main | `ERROR` branch | right main | right branch | worse | better |
| --- | --- | --- | --- | --- | --- | --- |
| brackets, marks, code, attributes, notes, comments | 831 | 227 | 36193 | 37700 | 3 | 1510 |
| extensions | 1758 | 465 | 33117 | 36651 | 6 | 3540 |
| cells | 36 | 4 | 34623 | 36549 | 7 | 1933 |

Seeds 7 and 8, run before the last commit, gave the same picture (28 worse lines of 240,000).

**Lines that read worse (16):**

    :k[*}=b{*{**
    ![{*{k="]"} ``*
    (![{*{k="]"}[<a@b.c>*
    |/ab|/a*/x/ |
    |*}{*:x[{** |
    | ^[/a`{/{// |
    |*|*}*x*/}a/a~ |
    |/[|/]{.c}/x/| |
    | *~[^[](u)*x*](u) |
    |*|*a](u):x[{/*x*/} |
    *}{*{**:x[a
    ![{*{k="]"}*a*
    [{*"{k="]"}"b*
    ![`*{k="]"}*b*
    *a<a@b.c>:k[:x[{*{**
    :x[]/a:k[{*{k="]"}b*

I looked at the causes of these, not at each line in full:

- A wrong tree that an earlier false text reading hid. A bare mark does not open again inside an open span of its kind, so `|/ab|/a*/x/ |` now reads its second cell as the paragraph `/a*/x/` reads on main: one emphasis over `a*/x`, where the engine has `x`.
- `{*` followed by another mark or by an attribute, as in `{*{**` or `{*{k="]"}`. The parser still takes the star for a bare opener or closer (C2-I-060).

**`ERROR` trees that remain:** the largest group is an image bracket with an attribute and no destination, `![a]{.c}`. It is an `ERROR` on main too and needs a change in `grammar.js`. In `:x[![a]{.c}` main hid it inside a wrong extension, so this line and others like it are new `ERROR` trees. A few rare shapes remain apart from that, for example `{{*:x[/`)*}]{.c}`, `:k[^[^[]]{.c} :k[*` and ``:x[:x[^[^[\a]]{.c}``; the last one is new as well.

## Time

Milliseconds, main and branch. 128 KB, one construct per paragraph, one run each (ordinary text three runs; both builds ranged from 84 to 91). Measured before the last commit, except ordinary text, which was measured again on the final code: 88.2 and 86.5, against 87.4 to 88.1 for the build before it.

| Input | main | branch |
| --- | --- | --- |
| ordinary text | 86.5, 87.5, 87.3 | 87.5, 88.4, 84.4 |
| `\| *a \|*x* \|` | 94.4 | 107.2 (the strong span is now parsed) |
| `:x[/] ![a *b* c]` | 47.0 | 95.2 (the swallowed text is now parsed) |
| `:x[{k="]"} x` | 81.4, `ERROR` | 44.0 |
| `:x[{k="]"}<a@b.c> x` | 54.7, `ERROR` | 42.9 |
| ``:x[^[`]`] b`` | 88.0, `ERROR` | 78.5 |
| ``:x[`]`] x`` | 79.0 | 77.1 |
| `:x[a :k[b] c` | 70.7 | 71.1 |
| `*a :x[b*]` | 99.1, `ERROR` | 84.0 |
| `*a [^c*:k[a]` | 78.7, `ERROR` | 64.0 |
| `*a{* b` | 108.1 | 114.3 |
| `*a [b](c* d` | 195.7 | 195.0 |

**Slower: the same construct repeated on one long line.** These grow with the square of the line length, so they were measured at 4, 8 and 16 KB, not at 128 KB. Final code:

| One line of | 4 KB | 8 KB | 16 KB |
| --- | --- | --- | --- |
| ``:x[`]`] `` | 1.3 → 24.3 | 2.5 → 91.7 | 5.2 → 355.7 |
| `*a :x[b*] ` (`ERROR` on main) | 3.0 → 33.3 | 6.3 → 125.0 | 13.0 → 487.8 |
| `*a [^c*:k[a] ` (`ERROR` on main) | 1.9 → 23.9 | 4.0 → 88.6 | 9.1 → 345.7 |
| `:x[*a :k[b*] ` | 22.2 → 54.6 | 82.9 → 202.2 | 317.1 → 775.4 |
| ``:x[a` `` | 21.6 → 30.0 | 79.9 → 114.7 | 311.4 → 450.9 |
| `:x[a ` | 60.3 → 78.5 | 230.7 → 297.3 | 915.5 → 1174.5 |

The first three were linear on main. They now take the path that neighbours such as `:x[[a]b] ` already take on main (171 ms at 16 KB, before and after). Two long lines became much faster: `attr_br` (brackets with attributes) 1867 → 45 at 128 KB, and a line of extensions with marks 601 → 11 at 16 KB.

## Still open

- `![a]{.c}` and the rarer `ERROR` shapes above.
- The quadratic time on one long line above.
- A bare mark inside an open span of its own kind, as in `/a*/x/`.
- `{*` in front of other markup, as in `*a{* b*`, where the span still closes at `{*`; the engine closes it at the last star.
- `^[]`, and an unfinished `(` behind a footnote label that holds a bracket.
- `EXTENSION_FALLBACK`, `INLINE_EXTENSION_CUT` and `INLINE_CUT_CODE` in `src/scanner.c` are still read but no longer set. Removing them is a clean-up of its own.

DONE
