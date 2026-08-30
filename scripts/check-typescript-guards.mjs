import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const repoRoot = process.cwd();
const sourceRoot = path.join(repoRoot, "src");
const forbiddenText = ["@ts-ignore", "@ts-expect-error", "@ts-nocheck", "eslint-disable"];
const violations = [];

function collectTypeScriptFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectTypeScriptFiles(entryPath));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(entryPath);
  }
  return files.sort();
}

for (const filePath of collectTypeScriptFiles(sourceRoot)) {
  const sourceText = fs.readFileSync(filePath, "utf8");
  const relativePath = path.relative(repoRoot, filePath);
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  function visit(node) {
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
      violations.push(`${relativePath}:${line} — any`);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  for (const pattern of forbiddenText) {
    let position = sourceText.indexOf(pattern);
    while (position !== -1) {
      const line = sourceText.slice(0, position).split("\n").length;
      violations.push(`${relativePath}:${line} — ${pattern}`);
      position = sourceText.indexOf(pattern, position + pattern.length);
    }
  }
}

if (violations.length > 0) {
  for (const violation of violations) console.error(violation);
  process.exitCode = 1;
} else {
  console.log("TypeScript guards: no violations in src/**/*.ts");
}
