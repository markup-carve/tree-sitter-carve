// The parser stays near the size of the 0.1 releases (15,155 states in 0.1.14).
// A rule written as one sequence of optional slots expands into every
// combination of them; `tree-sitter generate --report-states-for-rule -` names it.
import { readFileSync } from "node:fs";

const limit = 16000;
const source = readFileSync("src/parser.c", "utf8");
const states = Number(source.match(/#define STATE_COUNT (\d+)/)?.[1]);
if (!(states <= limit)) {
  console.error(
    `parser-size: src/parser.c has ${states} states, limit ${limit}`,
  );
  process.exit(1);
}
console.log(`parser-size: ${states} states (limit ${limit})`);
