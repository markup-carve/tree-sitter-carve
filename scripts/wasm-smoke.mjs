import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const wasmPath = resolve(process.argv[2] ?? "tree-sitter-carve.wasm");
const queryDirectory = new URL("../queries/", import.meta.url);
const queryFiles = (await readdir(queryDirectory))
  .filter((name) => name.endsWith(".scm"))
  .sort();
const querySources = new Map(
  await Promise.all(
    queryFiles.map(async (name) => [
      name,
      await readFile(new URL(name, queryDirectory), "utf8"),
    ]),
  ),
);
const sample = `= Heading

Text *strong* and /emphasis/.

::: note
Inside
:::

\`\`\`js
const x = 1
\`\`\`
`;

const versions = [
  ["lowest", require("web-tree-sitter-lowest")],
  ["newest", require("web-tree-sitter-newest")],
];

let expectedCaptures;

for (const [label, module] of versions) {
  const Parser = module.Parser ?? module;

  await Parser.init();
  const Language = module.Language ?? Parser.Language;
  const language = await Language.load(wasmPath);
  const parser = new Parser();
  parser.setLanguage(language);

  const tree = parser.parse(sample);
  assert.equal(tree.rootNode.hasError, false, `${label} parse contains ERROR`);

  const queries = new Map(
    [...querySources].map(([name, source]) => [
      name,
      module.Query
        ? new module.Query(language, source)
        : language.query(source),
    ]),
  );
  const captures = queries
    .get("highlights.scm")
    .captures(tree.rootNode)
    .map(({ name, node }) => `${name}:${node.startIndex}-${node.endIndex}`);

  assert.equal(
    captures.length,
    21,
    `${label} returned an unexpected capture count`,
  );
  expectedCaptures ??= captures;
  assert.deepEqual(
    captures,
    expectedCaptures,
    `${label} returned different highlight captures`,
  );

  // Behind an extension's closer the scanner reads on to tell it from another
  // `]`: up to the end of input, where 0.22 loses the token after a column read,
  // and over a gap between included ranges that hides a line end.
  const closer = ":x[[a] b]";
  const gap = (before, after) => [
    `${before}\n${after}`,
    [[0, 0, before.length], [1, before.length + 1, after.length]].map(
      ([row, startIndex, column]) => ({
        startIndex,
        endIndex: startIndex + column,
        startPosition: { row, column: 0 },
        endPosition: { row, column },
      }),
    ),
  ];
  const closerCases = Array.from({ length: 16 }, (_, i) => i + 20).map((n) => [
    closer + "x".repeat(n),
  ]);
  for (const [source, includedRanges] of [
    ...closerCases,
    gap(`${closer} `, "x".repeat(41)),
    gap(":x[a[", `b${"]".repeat(37)}`),
  ]) {
    const closed = parser.parse(source, null, { includedRanges });
    assert.match(
      closed.rootNode.toString(),
      /^\(document \(paragraph \(extension_inline [^E]*$/,
      `${label} lost the closer of ${JSON.stringify(source)}`,
    );
    closed.delete();
  }

  for (const query of queries.values()) query.delete?.();
  tree.delete();
  parser.delete();
  language.delete?.();
  console.log(
    `${label}: parsed without ERROR, compiled ${queries.size} queries, and returned 21 highlight captures`,
  );
}
