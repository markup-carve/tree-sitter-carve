import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Parser from 'tree-sitter';

const require = createRequire(import.meta.url);
const language = require('../bindings/node');
const parser = new Parser();
parser.setLanguage(language);
const highlights = new Parser.Query(language,
  readFileSync(new URL('../queries/highlights.scm', import.meta.url), 'utf8')
    .replace(/\(#offset![^)]*\)/g, ''));
const arrows = ['-->', '<--', '<-->', '==>', '<==', '<==>', '--->', '<---', '<--->', '===>', '<===', '<===>'];
const comparisons = ['!=', '<=', '>='];
const textRuns = ['->', '<-', '=>', '<->', '<=>', '---->', '<====', '-->>', '-<--', '====>', '==-->', '!==', '>>=', '<<=', '>=>', '<=<', '=>='];

for (const [run, smart] of [
  ...arrows.map(run => [run, true]),
  ...comparisons.map(run => [run, true]),
  ...textRuns.map(run => [run, false]),
]) {
  const source = `a ${run} b`;
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  const runs = tree.rootNode.descendantsOfType('operator_run');
  assert.deepEqual(runs.map(node => node.text), [run], `whole run: ${run}`);
  const captured = highlights.captures(tree.rootNode)
    .filter(c => c.name === 'string.special' && c.node.type === 'operator_run')
    .map(c => c.node.text);
  assert.deepEqual(captured, smart ? [run] : [], `scope: ${run}`);
}
for (const run of ['==>', '===>', '-->', '>=', '<==>']) {
  const source = `a${run}b`;
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  assert.deepEqual(tree.rootNode.descendantsOfType('operator_run').map(node => node.text), [run], source);
}
for (const source of ['{=a >=}', '{-a -->-}']) {
  assert.equal(parser.parse(source).rootNode.hasError, false, `braced closer: ${source}`);
}
const formatted = [
  ['*a -->*', ['-->']], ['{*a -->*}', ['-->']],
  ['{+a -->+}', ['-->']], ['{=a -->x=}', ['-->']],
  ['{-a -->-}', ['-->']], ['{=a >=}', []],
  ['{=a ==> b=}', ['==>']], ['{=a ===> b=}', ['===>']],
  ['{-a ==> b-}', ['==>']], ['{-a ===> b-}', ['===>']],
  ['{=a != b=}', ['!=']], ['{=a\t!= b=}', ['!=']],
  ['{-a != b-}', ['!=']], ['{=a =}', []],
  ['a -->+ b', ['-->']], ['a <=+ b', ['<=']],
];
for (const [source, expected] of formatted) {
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  const captured = highlights.captures(tree.rootNode)
    .filter(c => c.name === 'string.special' && ['operator_run', 'braced_operator_run'].includes(c.node.type))
    .map(c => c.node.text);
  assert.deepEqual(captured, expected, source);
}
console.log(`0.2.1 operator runs: ${(arrows.length + comparisons.length + textRuns.length) * 2 + 7 + formatted.length * 2} assertions passed`);
