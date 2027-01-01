# Report: bracket pairing and the image bracket with attributes

Base: `cloud/b15-ts~1`. Branch: `cloud/b19-ts`, 16 commits and this report.
Engine: `@markup-carve/carve` 0.2.5 from npm. Spec: clone of markup-carve/carve, `spec/0.2`.

Short version:

- All nine review shapes and both issue shapes give no error tree now.
- Error trees on 180,000 new generated lines: main 3,572, base 1,497, now 174.
- **The target "no line worse than main" is not fully met.** 35 of the 180,000 lines are: 8 have an error tree that main did not have (main read none of these 8 as the engine does), and 27 that main read right now read differently. All are listed below with their cause.

## What changed

All nine findings reproduced on the base.

| Finding | Shape | Result | Commit |
| --- | --- | --- | --- |
| 1 | ``*a :x[^[b] c*]`` | no error, as the engine | 3a6d24d |
| 2 | ``^[:x[`]`]`` | no error, as the engine: the note opener is text | 22a894b |
| 3 | ``:x[*a [b]{k="["}] c*`` | no error, as the engine | 998f6b9 |
| 4 | ``*a [^b %% ]*`` | no error, as the engine | 3a6d24d |
| 5 | ``\| *a [^b \| c] d* \|`` | two cells again | b678540 |
| 6 | ``*a :1[b*]``, ``*a :x_[b*]`` | strong span again | 3ef1a6f |
| 7 | ``{*a :x[`*}]`` | no error, as the engine; see "did not match" | 15680b3 |
| 8 | ``*a [^b* [d](c`` | strong span as the review asks; see "did not match" | 3a6d24d |
| 9 | ``*a /b [a{/*]`` | no error, as the engine | 9856d83 |

One function, `probe_footnote_atom`, reads a footnote label for the bare and for the qualified closer probe. All closer probes (bare, braced, combined, qualified) pass an attribute block through one reader, `probe_attribute_body`. The special path for code in extensions (`extension_with_ticks_read`) is gone. The depth shortcut is off when raw and qualified pairing disagree. The probes are still separate loops: they share the readers for these atoms, they are not merged into one function.

More causes, found by the generated comparison:

| Shape | Before | Commit |
| --- | --- | --- |
| ``[*{k="["}]{.c}*``, ``{*[*}{k="["}]{.c}``, ``/*{k="["}![*/]{.c}`` | error tree, or a pair across the bracket | c5d4568 |
| ``*a [/*]``, ``*{*[/*]`` | error tree (the first on main too) | 750e38c |
| ``[^{](](u)`` | error tree, main had none | 7404685 |
| ``/*b <a@b.c> c`` | autolink lost, on main too | f3f0411 |
| ``/*b`*`` | strong span lost, on main too | cf0c97d |
| ``/* b`*/`` | error tree, on main too | 71e5190 |
| ``/[*b/*]`` | error tree, on main too | 0a36987 |

7683286 removes a slowdown that b678540 had added (three row shapes became quadratic).

### Image bracket with attributes (755703a)

`grammar.js` has a new zero-width external token `_mark_before_span`. The scanner gives it before a `!` whose bracket forms a span and no image, so the `!` is text and `[a]{.c}` is a span.

| | Base | Now |
| --- | --- | --- |
| Parser states | 10,123 | 10,141 (limit 16,000) |
| `src/parser.c` | 22,129,358 bytes | 22,305,042 bytes (+0.8 %) |

## Changed expectations

Three cases in `test/corpus/next2_unclosed_in_cells.txt`. Each has a new title with its clause.

- Two cases let an inline note hold a cell border. Cells are split before their content is read (C2-B-169, C2-B-223).
- One case had strong spans that closed at the mark of a braced opener without a closer. That mark is text (C2-I-060). The tree now equals the engine.

No test was deleted or skipped.

## Tests

Run on the last code commit, all pass:

| Check | Result |
| --- | --- |
| `npm test` | 1041 of 1041 corpus cases, parser size, 103 operator run assertions, extension angles |
| `npm run test:bracket-growth` | no FAIL |
| `npm run generate`, then `git diff --exit-code -- src` | no difference |
| `check-formatted`, `test:parser-warnings`, `test:version-surfaces` | pass |
| `test:final-terminator`, `test:editor-queries`, `test:marker-separators` | pass |
| `test:nesting-depth`, `test:binding-parity` (binding built again) | 25 cases, 1041 cases agree |
| `build-wasm`, `tree-sitter test --wasm`, `test:wasm` | 1041 of 1041, smoke test passes |
| `test:asan` with -O2 and -O3 | pass |
| `cargo fmt --check`, `cargo test` | pass |

The CI step that compiles each file in `queries/` and the one that loads the Node binding passed one commit earlier (71e5190) and were not repeated. CI itself was not run. Each fix has new corpus cases; the shapes were seen with the wrong tree before the fix.

## Repro

```sh
d=$(mktemp -d); i=0
while IFS= read -r line; do i=$((i+1)); printf '%s\n' "$line" > $d/$i.crv
  printf '%-24s %s\n' "$line" "$(npx tree-sitter parse $d/$i.crv 2>/dev/null | grep -v '^/' | tr -d '\n' | sed -E 's/ *\[[0-9]+, [0-9]+\] - \[[0-9]+, [0-9]+\]//g; s/ +/ /g' | cut -c1-190)"
done <<'EOF'
*a :x[^[b] c*]
^[:x[`]`]
:x[*a [b]{k="["}] c*
*a [^b %% ]*
| *a [^b | c] d* |
*a :1[b*]
*a :x_[b*]
{*a :x[`*}]
*a [^b* [d](c
*a /b [a{/*]
![a]{.c}
:x[![a]{.c}
EOF
```

Output:

```text
*a :x[^[b] c*]           (document (paragraph (extension_inline (extension_marker_begin) content: (content (inline_note content: (content))))))
^[:x[`]`]                (document (paragraph (extension_inline (extension_marker_begin) content: (content (verbatim begin_marker: (verbatim_marker_begin) content: (content) end_marker: (verbatim_marker_end))))))
:x[*a [b]{k="["}] c*     (document (paragraph (extension_inline (extension_marker_begin) content: (content (span content: (content) attribute: (inline_attribute (args (key_value key: (key) value: (value)))))))))
*a [^b %% ]*             (document (paragraph (trailing_comment)))
| *a [^b | c] d* |       (document (table (table_row (table_cell) (table_cell))))
*a :1[b*]                (document (paragraph (strong begin_marker: (strong_begin) content: (content) end_marker: (strong_end))))
*a :x_[b*]               (document (paragraph (strong begin_marker: (strong_begin) content: (content) end_marker: (strong_end))))
{*a :x[`*}]              (document (paragraph (extension_inline (extension_marker_begin) content: (content))))
*a [^b* [d](c            (document (paragraph (strong begin_marker: (strong_begin) content: (content) end_marker: (strong_end))))
*a /b [a{/*]             (document (paragraph (strong begin_marker: (strong_begin) content: (content) end_marker: (strong_end))))
![a]{.c}                 (document (paragraph (span content: (content) attribute: (inline_attribute (args (class))))))
:x[![a]{.c}              (document (paragraph (span content: (content) attribute: (inline_attribute (args (class))))))
```

## Generated comparison with the engine

Seeds 921, 922, 923, used only for this last run. 20,000 lines for each seed and each of three alphabets (brackets, extensions, cells): 180,000 lines. Footnote nodes are left out of the comparison, because the engine writes an undefined reference as text. Seeds 701 to 703, 811 to 813, 901 to 903 and 911 to 913 were used to find causes.

| | Main | Base | Now |
| --- | --- | --- | --- |
| Lines with an error tree | 3,572 | 1,497 | 174 |
| Lines read as the engine, no error | 152,773 | 163,814 | 170,607 |

Lines with an error tree that main did not have (8), reduced to the smallest form. Twin: the same shape without the detail that hid the fault on main.

| Shape | Lines | Cause |
| --- | --- | --- |
| ``/*{*/**/``, ``{*/**/*/``, ``[/*{k="]"}**/``, ``:x_[/*{k="]"}**/`` | 4 | A star behind a star counts as half of `*/`. Twin ``/*a**/`` is an error on main. |
| ``*![*[^]{.c}*`` | 1 | Twin ``*[*[^]{.c}*`` is an error on main. |
| ``[{k="]"}![^[:x[]]{.c}`` | 1 | Twin ``[b![^[:x[]]{.c}`` is an error on main. |
| ``\| [{*`]{.c}*} \|`` | 1 | Twin ``[{*`]{.c}*}`` is an error on main. |
| ``/^[^[/{k="]"}`` | 1 | The label ends at the `]` in the quoted value, the emphasis probe passes the value whole. **Error on the base too, no error on main.** |

Lines that main read right and that read worse now (27):

| Shapes | Cause |
| --- | --- |
| ``/*`*x*``, ``/*/b`/``, ``/*/a`/``, ``/*/x`/``, ``/* /`/``, ``{**/*x*``, ``*x*{*\|*x*``, ``[/{/]/``, ``/{%%}/{/``, ``*[*][{*``, ``/*:1[*]{*``, ``\| [^`\|{*]{.c}*} \|`` | The grammar lets the first opener take a closer that belongs to a later opener of its kind. ``/*b *x*``, ``/*/b/`` and ``/* /b/`` read wrong on main too. Main was right only because an unclosed code run or a braced opener stopped its probe. |
| ``[{k="["}*]*``, ``[*{k="["}]*``, ``[{k="["}/]/``, ``:x_[*{k="["}]*``, ``a:k[*{k="]"}*x*``, ``{*[*}{k="["}]`` | A mark that opens inside a text bracket may not close behind it. ``[*a]*`` reads wrong on main too. Main was right only because it did not see the bracket close. |
| ``[^/*`*](``, ``[^^[{k="["}](`` | The same two causes inside a label with an unfinished destination. |
| ``*\ {**``, ``/*\ %%<a@b.c>``, ``\ %%:1[{k="["}]{.c}`` | The space of an escape counts as a clean boundary and as no space before a comment. |
| ``/*  %%<a@b.c>``, ``/  %%/*<a@b.c>``, ``` `  %%:1[{k="]"}]{.c} ``` | A line comment behind two spaces is not seen behind some openers. The last one only with a bracket in the value. |

The causes in the last three rows were named from the trees and were not traced in the code.

Seeds 701 to 703 and 911 to 913, run again on the final code, show one more line that main read right and that is an error now: ``[{k="]"}^[^]{.c}``. It is an error on the base too, and so is ``[{k="b"}^[^]{.c}`` on main.

## Files of the spec repository

1,318 `.crv` and `.md` files, trees with positions. 5 files have an error tree on main, on the base and now.

- Base to now: 1 file. `docs/nested-braced-emphasis.md`: in ``{*a *b c*`` the strong span starts at the second star, not at the brace. The engine does the same (C2-I-060).
- Main to now: that file and `spec/0.2/UPGRADING.md`, where ``/{/`` is no longer emphasis. That row of the file says so itself (C2-I-047). The base already has this change.

## Time

Milliseconds to parse 128 KB, best of three. The input is repeated as paragraphs.

| Input | Main | Base | Now |
| --- | --- | --- | --- |
| ordinary text, `docs/*.md` of the spec repository | 75 | 76 | 78 |
| ``*a :x[^[b] c*]`` | 89 | 75 | 91 |
| ``^[:x[`]`]`` | 90 | 108 | 117 |
| ``:x[*a [b]{k="["}] c*`` | 80 | 54 | 91 |
| ``*a [^b %% ]*`` | 89 | 86 | 92 |
| ``\| *a [^b \| c] d* \|`` | 110 | 118 | 110 |
| ``*a :1[b*]`` | 161 | 134 | 161 |
| ``*a :x_[b*]`` | 149 | 128 | 146 |
| ``{*a :x[`*}]`` | 79 | 88 | 91 |
| ``*a [^b* [d](c`` | 167 | 164 | 172 |
| ``*a /b [a{/*]`` | 179 | 88 | 173 |
| ``![a]{.c}`` | 122 | 118 | 103 |
| ``:x[![a]{.c}`` | 83 | 92 | 94 |
| ``*a [/*]`` | 135 | 132 | 185 |
| ``[*{k="["}]{.c}*`` | 77 | 662 | 76 |
| ``[^{](](u)`` | 135 | 1178 | 137 |
| ``/*b <a@b.c> c`` | 81 | 80 | 72 |
| ``/*b`*`` | 114 | 114 | 125 |
| ``/* b`*/`` | 198 | 194 | 138 |

The ordinary text is within the noise of this machine. ``*a [/*]`` is slower because it now forms strong spans in place of error trees. Of 142 growth shapes, one is slower by more than half than before the image commit: many unclosed `![a ` before one `]`, 49 to 79 ms at 8k repeats. It stays linear.

## Points of the task that did not match

- Finding 7, the extension with an unclosed code run: the review asks to keep the strong closer for the outer span. The extension pairs its bracket first (C2-I-094), and the engine gives an extension and a literal ``{*``. The branch follows the clause.
- Finding 8, ``*a [^b* [d](c``: the review expects a strong span, and the branch gives it. The engine gives none, and C2-I-087 (a label is one atom) supports the engine. I did not follow the clause here: without the check for the unfinished destination, ``[*a [^b* [d](c]{.c}`` becomes an error tree, because the grammar joins the unfinished destination to the label. It needs a grammar change.
- The codex review, the push to the release pull request and the CI result were skipped, as the task says.

## Still open

- All shapes in the two tables above.
- Finding 8 against C2-I-087, see above.
- `[]{.c}` and `![]{.c}` are plain text in the grammar, the engine makes an empty span. Unchanged.
- `![^a]{.c}` gives a footnote reference, the engine a span over `^a`. Unchanged.
- ``[*a]*`` and ``[x *]*`` give no strong span, the engine gives one. Same on main.

## Changelog lines

- A footnote label reads the same in every bracket lookahead: not in an extension, not across a line comment, not before an unfinished destination.
- Footnote labels and inline notes end at the border of their table cell.
- Only names that an extension can have hide the marks in their brackets.
- An inline note pairs its bracket around the code of an extension in it.
- An extension finds its closer behind a bracket in a quoted attribute value.
- A braced closer behind an unclosed code run in an extension stays content of the extension.
- The mark of a braced opener without a closer is text everywhere and closes nothing.
- `![a]{.c}` is a `!` and a span with attributes, no error tree.
- A bracket in a quoted attribute value no longer misleads the search for a closer.
- `*a [/*]` closes its strong span behind the slash.
- A destination with nested parentheses behind a footnote label no longer gives an error tree.
- An autolink behind `/*` that opens nothing is an autolink again.
- An unclosed code run behind `/*` no longer hides the closer behind it.
- ``/* b`*/`` is emphasis, no error tree.
- `/[*b/*]` closes its emphasis before the star.

DONE
