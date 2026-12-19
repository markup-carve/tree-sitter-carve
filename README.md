# tree-sitter-carve

[![CI](https://img.shields.io/github/actions/workflow/status/markup-carve/tree-sitter-carve/ci.yml?branch=main&label=CI)](https://github.com/markup-carve/tree-sitter-carve/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/tree-sitter-carve)](https://www.npmjs.com/package/tree-sitter-carve)
[![crates.io](https://img.shields.io/crates/v/tree-sitter-carve)](https://crates.io/crates/tree-sitter-carve)
[![PyPI](https://img.shields.io/pypi/v/tree-sitter-carve)](https://pypi.org/project/tree-sitter-carve/)
[![License](https://img.shields.io/github/license/markup-carve/tree-sitter-carve)](LICENSE)

Tree-sitter grammar for [Carve](https://markup-carve.github.io/carve/), a
lightweight markup language for readable source and structured documents.

This grammar describes Carve 0.2. The Carve 0.1 grammar is gone; the 0.1.x
releases of this package keep it.

It provides editor-facing parsing, highlighting, and structural navigation for
Carve syntax, including:

- `/italic/`, `*bold*`, and `/*bold italic*/`
- the braced-only `{=highlight=}`, `{^superscript^}` and `{,subscript,}`
  (a bare `=`, `^` or `,` is literal text)
- `$` plus backtick math spans, and `$$` plus backtick display math spans
- `:name[content]` inline extensions, `@mentions`, `#tags`, and `:emoji:`
- `%%` line comments, trailing inline `%%` comments, and `%%%` fenced comments
- snippet definitions (`{$name}: value`) and snippet uses (`{{ $name }}`)
- headings, lists, tables, fenced code, links, images, attributes, footnotes,
  captions, and divs
- an attribute run at the end of a code fence or div opener (`` ```js {.x} ``,
  `::: note {#n}`), parsed as an `opener_attributes` node in the
  `attributes` field; `queries/highlights.scm` paints its braces like any
  other attribute block, so an editor query can match it with
  `(opener_attributes) @attribute`

## Scope

This repository is the grammar layer, not the canonical parser or renderer. It
aims to produce useful, error-free syntax trees for the covered Carve corpus.
The [Carve specification](https://markup-carve.github.io/carve/) defines the
language; engine conformance and rendered output are checked in their
respective implementation repositories.

### Known differences

A few inputs parse differently from the reference engine:

- A shortcut image such as `![later]` is an image only when a definition of
  `later` exists, and the definition may come later in the document. The
  grammar reads in one pass and knows no definitions, so the brackets stay
  text.
- A bare delimiter inside an open span of its own kind, such as the inner `/`
  in `/a /b/ c/`, is text here, while the specification nests the kind in
  itself (C2-I-051). The closer probes that keep long paragraphs linear store
  one answer per delimiter kind, and nesting needs one per depth.

## Browser use

Each release ships `tree-sitter-carve.wasm` in the npm package and as a GitHub
release asset. Copy that file to a URL served by your application, then load it
with `web-tree-sitter`:

```js
import { Language, Parser, Query } from "web-tree-sitter";

await Parser.init();
const carve = await Language.load("/parsers/tree-sitter-carve.wasm");
const parser = new Parser();
parser.setLanguage(carve);

const tree = parser.parse("= Hello");
const highlights = await fetch("/queries/carve-highlights.scm").then(
  (response) => response.text(),
);
const query = new Query(carve, highlights);
const captures = query.captures(tree.rootNode);
```

The npm copy is at
`node_modules/tree-sitter-carve/tree-sitter-carve.wasm`. The matching release
asset includes a `.sha256` checksum. Highlight, injection and tags queries are in
the package's `queries/` directory.

CI tests this grammar with `web-tree-sitter` 0.22.6 and 0.27.0. Version 0.22.6
uses the older default `Parser` export and `language.query(...)` API; the
example above uses the 0.27.0 API.

## Development

Contributor setup, corpus checks, generated-artifact hygiene, and maintenance
notes are in the [development guide](docs/development.md).
