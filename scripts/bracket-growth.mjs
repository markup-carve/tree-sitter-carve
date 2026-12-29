#!/usr/bin/env node
// Checks that long bracket runs parse in linear work (#770). Builds
// tests/bracket-growth-driver.c with the parser, the scanner and the vendored
// runtime counting the branches they take, so no result depends on how fast the
// runner is or what else it runs (#864). Then checks that a scanner made
// quadratic fails the same measurement.
import { mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = path.join(root, 'node_modules', 'tree-sitter', 'vendor', 'tree-sitter', 'lib');

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, timeout: 600_000 });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { stdout += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { stderr += text; });
    child.on('error', reject);
    child.on('close', (status, signal) => {
      if (signal) stderr += `${path.basename(command)} ${args.join(' ')}: ended by ${signal}\n`;
      // Not 1, which is the driver's own answer for a shape over the limit.
      resolve({ status: status ?? 2, stdout, stderr });
    });
  });
}

// GCC and Clang both take trace-pc. -fno-builtin keeps a loop a loop, where the
// optimizer may otherwise turn it into a libc call that counts nothing.
const counted = ['-O1', '-fno-builtin', '-fsanitize-coverage=trace-pc', '-include', 'tests/work-counter.h'];
const sources = [
  ['tests/bracket-growth-driver.c', ['-O2']],
  ['tests/bracket-growth-rescan.c', counted],
  [path.join(ts, 'src', 'lib.c'), counted],
  ['src/parser.c', counted],
  ['src/scanner.c', counted],
];

async function main(build) {
  const cc = process.env.CC || 'cc';
  const binary = path.join(build, 'bracket-growth');
  const objects = sources.map((_, i) => path.join(build, `${i}.o`));
  const compiles = await Promise.all(sources.map(([source, flags], i) => run(cc, [
    '-D_GNU_SOURCE', '-std=c11', ...flags,
    `-I${path.join(ts, 'include')}`, `-I${path.join(ts, 'src')}`, '-Isrc',
    '-c', source, '-o', objects[i],
  ])));
  let broken = compiles.find(({ status }) => status !== 0);
  if (!broken) {
    const link = await run(cc, [...objects, '-o', binary]);
    if (link.status !== 0) broken = link;
  }
  if (broken) {
    process.stderr.write(broken.stderr || broken.stdout);
    return broken.status;
  }

  // Counts do not depend on load, so the shapes can share the machine.
  const shards = availableParallelism();
  const [rescan, ...results] = await Promise.all([
    run(binary, ['--rescan']),
    ...Array.from({ length: shards }, (_, i) => run(binary, [String(i), String(shards)])),
  ]);
  // Back in the order the driver lists the shapes.
  const lines = results.map(({ stdout }) => stdout.split('\n').slice(0, -1));
  for (let row = 0; lines.some((shard) => row < shard.length); ++row) {
    for (const shard of lines) if (row < shard.length) console.log(shard[row]);
  }
  for (const { stderr } of results) process.stderr.write(stderr);
  let status = Math.max(...results.map((result) => result.status));

  if (rescan.status === 1 && rescan.stdout.startsWith('FAIL')) {
    console.log(`ok   a quadratic scanner is refused: ${rescan.stdout.slice(4).trim()}`);
  } else {
    console.error(`FAIL a quadratic scanner is not refused:\n${rescan.stdout}${rescan.stderr}`);
    status ||= 1;
  }
  return status;
}

const build = mkdtempSync(path.join(tmpdir(), 'carve-bracket-growth-'));
try {
  process.exitCode = await main(build);
} finally {
  rmSync(build, { recursive: true, force: true });
}
