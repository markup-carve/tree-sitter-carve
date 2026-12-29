// A long read that finds no `>` before an extension's closer answers for its own
// line only. The autolink behind the next line end must still open.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Parser from 'tree-sitter';

const require = createRequire(import.meta.url);
const parser = new Parser();
parser.setLanguage(require('../bindings/node'));

// Longer than any threshold that lets such a read leave an answer.
const long = `:x[<${'x'.repeat(3000)}`;
const cases = {
  'a line feed': `${long}\n<x:y>]\n`,
  'a lone carriage return': `${long}\r<x:y>]\n`,
  'a label with an escaped bracket over a line end': `${long} [k][z\\]d\ne] <x:y>]\nx]\n`,
  'a footnote label with an escaped bracket over a line end': `${long} [^z\\]d\ne] <x:y>]\nx]\n`,
};
for (const [name, source] of Object.entries(cases)) {
  const { rootNode } = parser.parse((index) => source.slice(index, index + 1024));
  assert.equal(rootNode.hasError, false, name);
  assert.equal(rootNode.descendantsOfType('autolink').length, 1, name);
}
console.log(`extension angles: ${Object.keys(cases).length} line ends kept their autolink`);
