import assert from 'node:assert/strict';
import Parser from 'tree-sitter';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const language = require('../bindings/node');
const parser = new Parser();
parser.setLanguage(language);
const query = name => new Parser.Query(language, language.querySource(name));
const fold = query('folds'), objects = query('textobjects'), context = query('context');
const tags = query('tags');

function has(query, source, name, type, text) {
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  const captures = query.captures(tree.rootNode);
  assert.ok(captures.some(c => c.name === name && c.node.type === type && c.node.text === text),
    `${name}/${type}: missing range ${JSON.stringify(text)}`);
}

for (const [source, type] of [
  ['> quote\n> more\n', 'block_quote'],
  [':: term\n: body\n', 'definition_list'],
  ['| a | b |\n| c | d |\n', 'table'],
  ['[^n]: note\n  more\n', 'footnote'],
  ['---\na: b\n---\n', 'frontmatter'],
  ['%%%\nhidden\n%%%\n', 'fenced_comment_block'],
]) has(fold, source, 'fold', type, source);
has(fold, '{table}\n```csv\na,b\n```\n', 'fold', 'table', '```csv\na,b\n```\n');
has(fold, '= First\n\nText.\n\n{#two}\n= Second\n\nBody.\n', 'fold', 'section', '= First\n\nText.\n\n');

// A corpus file cannot hold these two: a long marker run and `---json` read as its own separators.
for (const width of [256, 257]) {
  const source = `= A\n\n{.a}\n${'='.repeat(width)} t\n`;
  has(fold, source, 'fold', 'section', source);
}
// More than six marks, or marks without a space, are text, also directly below a heading.
for (const mark of '=#') for (const gap of ['', '\n']) for (const host of ['', '> ', '- ']) {
  const lead = host === '- ' ? '  ' : host;
  for (const [width, text] of [[6, ' t'], [7, ' t'], [255, ' t'], [256, ' t'], [257, ' t'], [1, 't'], [7, ''], [256, '']]) {
    const source = `${host}= A\n${gap && lead + gap}${lead}${mark.repeat(width)}${text}\n`;
    const { rootNode } = parser.parse(source);
    assert.equal(rootNode.hasError, false, source);
    assert.equal(rootNode.descendantsOfType('heading').length, width === 6 ? 2 : 1, source);
  }
}
has(fold, '= A\n\n---json\n{"name":1}\n', 'fold', 'frontmatter', '---json\n{"name":1}\n');

// A corpus tree shows no ranges, so the cell text is checked here.
for (const [source, cells] of [
  ['|Ann|30|\n', ['Ann', '30']],
  ['| Alice| Bob|\n', [' Alice', ' Bob']],
  ['|a|b|\n+more|second|\n', ['a', 'b', 'more', 'second']],
]) {
  assert.deepEqual(
    parser.parse(source).rootNode.descendantsOfType('table_cell').map(n => n.text), cells, source);
}
const highlights = query('highlights');
const headings = source => highlights.captures(parser.parse(source).rootNode)
  .filter(c => c.name === 'markup.heading' && c.node.type === 'table_cell').map(c => c.node.text);
assert.deepEqual(headings('|= Sum |=< a|=|\n|=SUM(A1)| = xyz |\n'), ['= Sum ', '=< a', '=']);
assert.deepEqual(headings('|a|\n+= text|\n'), []);

// The last capture over a node's own range is the color an editor shows.
const color = (source, text) => {
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  const found = highlights.captures(tree.rootNode)
    .filter(c => c.node.text.trimEnd() === text && !/^(_|conceal|spell|nospell|none)/.test(c.name));
  return found.at(-1)?.name;
};
for (const element of [
  '/b/', '*b*', '{_b_}', '{~b~}', '{=b=}', '{^b^}', '{,b,}', '{+b+}', '{-b-}', '/*b*/',
  '{# c #}', '^[n]', '[^n]', '[a](b)', '[a][b]', '[b][]', '![a](b)', '![a][b]', '![b][]',
  ':kbd[x]', '<https://a.b>', '`x`', '$`x`', '!`x`', ':smile:', '[s]',
]) {
  const source = `a ${element}{.x #i k=v}{.y} b\n`;
  assert.equal(color(source, '.x'), 'type', source);
  assert.equal(color(source, '.y'), 'type', source);
  assert.equal(color(source, '#i'), 'tag', source);
  assert.equal(color(source, 'k'), 'property', source);
  assert.equal(color(source, '{'), 'punctuation.bracket', source);
}
for (const text of ['x', '@bob', '#tag', '</#H>', '{% c %}', '{{ $v }}', '`x`{=html}', '[^[b]']) {
  const source = `a ${text}{.x #i} b\n`;
  assert.equal(color(source, '.x'), undefined, source);
  assert.equal(color(source, '#i'), undefined, source);
}
for (const [source, text, name] of [
  ['| a |{.x}\n', '.x', 'type'],
  ['| a |{.x}\n', '{', 'punctuation.bracket'],
  ['|= a | {.x}{#i} %% c\n', '#i', 'tag'],
  ['{table}\n```csv\na,b\n```\n', 'table', 'attribute.builtin'],
  ['{table}\n{{ d.csv @code:csv }}\n', 'table', 'attribute.builtin'],
  ['{table}\n{{ d.csv @code:"csv" }}\n', 'table', 'attribute.builtin'],
  ['{table}\n{{ d.crv }}\n', 'table', 'property'],
  ['```csv {table}\na,b\n```\n', 'table', 'attribute.builtin'],
  ['```js {table}\na,b\n```\n', 'table', 'property'],
  ['- a\n+\nb\n', '+', 'punctuation.special'],
  ['a (tm) b\n', '(tm)', 'string.special'],
  ['a +- b\n', '+-', 'string.special'],
  ['a ... b\n', '...', 'string.special'],
  ['a -- b\n', '--', 'string.special'],
]) assert.equal(color(source, text), name, `${source} ${text}`);

has(objects, ':: term\n: body\n', 'block.inner', 'term', 'term\n');
has(objects, ':: term\n: body\n', 'block.inner', 'definition', 'body\n');
has(objects, ':: term\n: body\n', 'function.outer', 'definition_list', ':: term\n: body\n');
for (const text of [':: term\n', ': body\n']) {
  has(objects, ':: term\n: body\n', 'function.inner', 'list_item', text);
  has(objects, ':: term\n: body\n', 'block.outer', 'list_item', text);
}
has(objects, ':abbr[word]\n', 'attribute.inner', 'content', 'word');
has(objects, ':abbr[word]\n', 'attribute.outer', 'extension_inline', ':abbr[word]');
const csvTable = '{table}\n```csv\na,b\n```\n';
has(objects, csvTable, 'function.inner', 'code', 'a,b\n');
const tableCaptures = objects.captures(parser.parse(csvTable).rootNode);
assert.equal(tableCaptures.filter(c => c.name === 'function.inner').length, 1,
  'a delimited table has exactly one inner textobject');
const captionedCsv = '{table}\n```csv\na,b\n```\n^ Caption\n';
const captionedCaptures = objects.captures(parser.parse(captionedCsv).rootNode);
assert.equal(captionedCaptures.filter(c => c.name === 'function.inner').length, 1,
  'a delimited table caption does not add a second inner textobject');
const pipeTable = '| a | b |\n|---|---|\n| 1 | 2 |\n^ Caption\n';
has(objects, pipeTable, 'function.inner', 'table_row', '| 1 | 2 |\n');
has(objects, pipeTable, 'function.inner', 'table_caption', '^ Caption\n');
for (const [source, type, body] of [
  ['{% hidden %}\n', 'braced_comment', ' hidden '],
  ['{# hidden #}\n', 'editorial_comment', ' hidden '],
  ['%%%\nhidden\n%%%\n', 'fenced_comment_block', 'hidden\n'],
]) {
  has(objects, source, 'comment.outer', type, type === 'fenced_comment_block' ? source : source.trimEnd());
  has(objects, source, 'comment.inner', 'content', body);
}
for (const [source, type] of [
  ['::: note\nbody\n:::\n', 'div'],
  ['> quote\n', 'block_quote'],
]) has(context, source, 'context', type, source);
function tag(source, kind, type, name) {
  const tree = parser.parse(source);
  assert.equal(tree.rootNode.hasError, false, source);
  const found = tags.matches(tree.rootNode).some(m =>
    m.captures.some(c => c.name === kind && c.node.type === type)
    && m.captures.some(c => c.name === 'name' && c.node.text === name));
  assert.ok(found, `${kind}/${type}: missing name ${JSON.stringify(name)}`);
}
tag('= Title\n', 'definition.section', 'heading', 'Title\n');
tag('# Hash title', 'definition.section', 'heading', 'Hash title');
tag('{#sec}\n= Title\n', 'definition.field', 'block_attribute', '#sec');
tag('A [word]{#w} here.\n', 'definition.field', 'inline_attribute', '#w');
tag('[ref]: https://a.b\n', 'definition.constant', 'link_reference_definition', 'ref');
tag('[^f]: note\n', 'definition.constant', 'footnote', 'f');
tag('A [text][ref].\n', 'reference.class', 'full_reference_link', 'ref');
tag('A ![alt][img].\n', 'reference.class', 'full_reference_image', 'img');
tag('A note[^f].\n', 'reference.class', 'footnote_reference', 'f');
// Neovim compiles #match? as a very-magic Vim regex, where a bare `=` is a
// quantifier (E866); a literal `=` must be spelled `[=]`, which Rust reads the same.
for (const name of readdirSync(new URL('../queries/', import.meta.url))) {
  const text = readFileSync(new URL(`../queries/${name}`, import.meta.url), 'utf8');
  for (const [, pattern] of text.matchAll(/#match\? @\S+ "((?:[^"\\]|\\.)*)"/g)) {
    assert.ok(!/=/.test(pattern.replace(/\[[^\]]*\]/g, '')),
      `${name}: #match? "${pattern}" has a bare = that Neovim reads as a quantifier`);
  }
}
// Every shipped query loads in Node, and no `#offset!` is lost on the way.
const shipped = readdirSync(new URL('../queries/', import.meta.url)).map(f => f.replace(/\.scm$/, ''));
const types = readFileSync(new URL('../bindings/node/index.d.ts', import.meta.url), 'utf8');
assert.deepEqual([...types.matchAll(/^  \| "(\w+)"/gm)].map(m => m[1]), shipped.sort());
for (const name of shipped) {
  const source = readFileSync(new URL(`../queries/${name}.scm`, import.meta.url), 'utf8');
  const offsets = query(name).setProperties.flatMap(p => Object.keys(p ?? {}))
    .filter(key => key.startsWith('offset.'));
  assert.equal(offsets.length, source.split('#offset!').length - 1, `${name}: offsets`);
}
const raw = query('injections').matches(parser.parse('`<br>`{=html}\n').rootNode)
  .find(m => m.captures.some(c => c.node.type === 'raw_inline_attribute'));
assert.equal(raw.setProperties['offset.injection.language'], '0 2 0 -1');
assert.equal(raw.captures.find(c => c.name === 'injection.language').node.text.slice(2, -1), 'html');
assert.throws(() => language.querySource('../package'), RangeError);
console.log('Editor query captures cover folds, definition bodies, comments, extensions, context and tags.');
