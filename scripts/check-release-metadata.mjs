import { readFileSync } from "node:fs";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const manifest = readJson("manifest.json");
const versions = readJson("versions.json");
const pkg = readJson("package.json");
const lock = readJson("package-lock.json");
const readme = readFileSync("README.md", "utf8");
const violations = [];

const expect = (condition, message) => {
  if (!condition) violations.push(message);
};

expect(manifest.id === "courrier", "manifest.id doit être courrier");
expect(manifest.name === "Courrier", "manifest.name doit être Courrier");
expect(/^\d+\.\d+\.\d+$/.test(manifest.version), "manifest.version doit respecter SemVer");
expect(manifest.version === pkg.version, "manifest.version et package.version doivent correspondre");
if (process.env.RELEASE_TAG !== undefined) {
  expect(process.env.RELEASE_TAG === manifest.version, "le tag doit correspondre exactement à manifest.version");
}
expect(manifest.version === "0.2.0", "manifest.version doit être 0.2.0");
expect(manifest.minAppVersion === "1.13.0", "manifest.minAppVersion doit être 1.13.0");
expect(versions[manifest.version] === manifest.minAppVersion, "versions.json doit déclarer la compatibilité de la version courante");
expect(versions["0.1.0"] === "1.8.7", "versions.json doit préserver la compatibilité 0.1.0");
expect(manifest.isDesktopOnly === false, "manifest.isDesktopOnly doit être false");
expect(typeof manifest.description === "string", "manifest.description doit être une chaîne");
expect(manifest.description.length <= 250, "manifest.description doit contenir au plus 250 caractères");
expect(manifest.description.endsWith("."), "manifest.description doit se terminer par un point");
expect(pkg.name === "courrier", "package.name doit être courrier");
expect(pkg.license === "GPL-3.0-only", "package.license doit être GPL-3.0-only");
expect(pkg.devDependencies?.obsidian === "1.13.1", "package.devDependencies.obsidian doit être 1.13.1");
expect(lock.version === pkg.version, "package-lock.version doit correspondre à package.version");
expect(lock.packages?.[""].version === pkg.version, "package-lock packages root version doit correspondre");
expect(lock.packages?.[""].license === "GPL-3.0-only", "package-lock packages root license doit être GPL-3.0-only");
expect(lock.packages?.[""].devDependencies?.obsidian === "1.13.1", "package-lock packages root obsidian doit être 1.13.1");
expect(lock.packages?.["node_modules/obsidian"]?.version === "1.13.1", "node_modules/obsidian doit être 1.13.1");
for (const obsolete of ["dist/courrier", "Reconstruction en cours", "RECONSTRUCTION_PLAN.md"]) {
  expect(!readme.includes(obsolete), `README.md ne doit pas contenir ${obsolete}`);
}

if (violations.length > 0) {
  for (const violation of violations) console.error(`Release metadata: ${violation}`);
  process.exitCode = 1;
} else {
  console.log("Release metadata: all checks passed");
}
