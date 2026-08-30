import fs from "node:fs";

const files = ["styles.css", "src/export/print-document.ts"];
const pattern = "!important";
const violations = [];

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  let position = source.indexOf(pattern);
  while (position !== -1) {
    const line = source.slice(0, position).split("\n").length;
    violations.push(`${file}:${line} — !important interdit`);
    position = source.indexOf(pattern, position + pattern.length);
  }
}

if (violations.length > 0) {
  for (const violation of violations) console.error(violation);
  process.exitCode = 1;
} else {
  console.log("CSS guards: no !important in styles.css");
}
