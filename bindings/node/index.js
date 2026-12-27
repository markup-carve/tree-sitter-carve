const { readFileSync } = require("fs");
const { join } = require("path");
const root = join(__dirname, "..", "..");

module.exports = require("node-gyp-build")(root);

try {
  module.exports.nodeTypeInfo = require("../../src/node-types.json");
} catch (_) {}

const queryNames = [
  "context",
  "folds",
  "highlights",
  "indents",
  "injections",
  "locals",
  "tags",
  "textobjects",
];

// node-tree-sitter refuses `#offset!`, so each one becomes the property
// `offset.<capture>` with the four numbers as its value.
module.exports.querySource = (name) => {
  if (!queryNames.includes(name)) {
    throw new RangeError(
      `Unknown query "${name}", expected one of: ${queryNames.join(", ")}`,
    );
  }
  return readFileSync(join(root, "queries", `${name}.scm`), "utf8").replace(
    /\(#offset!\s+@([\w.-]+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s*\)/g,
    '(#set! "offset.$1" "$2 $3 $4 $5")',
  );
};
