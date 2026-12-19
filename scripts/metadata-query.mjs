import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cli = new URL('../node_modules/.bin/tree-sitter', import.meta.url).pathname;
const root = new URL('..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'carve-meta-query-'));

function captures(query, source) {
  const path = join(dir, 'input.crv');
  writeFileSync(path, source);
  return execFileSync(cli, ['query', `queries/${query}.scm`, path], {
    cwd: root,
    encoding: 'utf8',
  });
}

for (const format of ['yaml', 'toml', 'json']) {
  const block = `a\n\n---${format}\nkey: value\n---\n`;
  const injection = captures('injections', block);
  assert.match(injection, /injection\.language/);
  assert.ok(injection.includes('text: `' + format + '`'));
  assert.match(injection, /injection\.content/);
  assert.match(captures('highlights', block), /markup\.raw\.block/);
  assert.match(captures('highlights', block), /punctuation\.delimiter/);
  assert.match(captures('folds', block), /capture: fold/);
}
const bare = captures('injections', '---\nkey: value\n---\n');
assert.match(bare, /injection\.content/);
assert.doesNotMatch(bare, /injection\.language/);
console.log('Later YAML, TOML and JSON frontmatter keep injection, highlight and fold captures.');

// The `+` that attaches a block to an item or quote is painted (C2-B-059);
// a refused one stays paragraph text.
for (const [source, start] of [['- a\n+\ntext\n', '(1, 0)'], ['> a\n+\ntext\n', '(1, 0)'], ['- +\ntext\n', '(0, 2)']]) {
  assert.ok(captures('highlights', source).includes(`punctuation.special, start: ${start}`), source);
}
assert.doesNotMatch(captures('highlights', '- a\n\n+\ntext\n'), /punctuation\.special, start: \(2, 0\)/);
console.log('The attaching `+` is highlighted; a refused one is not.');

// The attribute run that ends a fence or div opener is attributes, not an
// error (C2-B-254); a misplaced one stays invalid metadata.
for (const source of ['```js {.x}\ncode\n```\n', '::: note {#n}\nbody\n:::\n', '::: figure {#f}\n| x |\n:::\n']) {
  const paint = captures('highlights', source);
  assert.match(paint, /punctuation\.bracket, start: \(0, \d+\), end: \(0, \d+\), text: `\{`/, source);
  assert.doesNotMatch(paint, /capture: \d+ - error/, source);
}
assert.match(captures('highlights', '::: note {.x} "T"\nbody\n:::\n'), /error/);
console.log('Opener attribute runs are highlighted as attributes; misplaced ones as errors.');
