import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);
const rootPath = (path) => isCompiledTest ? `../../${path}` : `../${path}`;

const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));

test("manifest.json et package.json déclarent la même version (SemVer x.y.z)", () => {
  const manifest = JSON.parse(readFileSync(new URL(rootPath("manifest.json"), import.meta.url), "utf8"));
  const pkg = JSON.parse(readFileSync(new URL(rootPath("package.json"), import.meta.url), "utf8"));
  assert.equal(manifest.version, pkg.version);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/, "version doit être un SemVer x.y.z");
});

test("versions.json référence la version courante du manifest", () => {
  const manifest = JSON.parse(readFileSync(new URL(rootPath("manifest.json"), import.meta.url), "utf8"));
  const versions = JSON.parse(readFileSync(new URL(rootPath("versions.json"), import.meta.url), "utf8"));
  assert.ok(Object.hasOwn(versions, manifest.version), `versions.json doit contenir une entrée pour ${manifest.version}`);
});

test("manifest.json conserve l'identifiant de plugin 'courrier'", () => {
  const manifest = JSON.parse(readFileSync(new URL(rootPath("manifest.json"), import.meta.url), "utf8"));
  assert.equal(manifest.id, "courrier");
});

test("DEFAULT_SETTINGS conserve le schéma de réglages d'origine, étendu de l'identité d'expéditeur (Lot 13, voir AUDIT-FIDELITE.md)", () => {
  assert.deepEqual(DEFAULT_SETTINGS, {
    contactsFolder: "Ressources/Contacts",
    modelesFolder: "Ressources/Modeles",
    archiveFolder: "Archives",
    chrono: {},
    fontFamily: "Garamond",
    fontSize: "22",
    marginDxa: "1417",
    expediteurNom: "",
    expediteurOrganisation: "",
    expediteurAdresse: "",
    expediteurComplement: "",
    expediteurCodePostal: "",
    expediteurVille: "",
    expediteurPays: "",
    expediteurLieuSignature: "",
    expediteurEnTeteImage: "",
    expediteurSignatureImage: "",
  });
});
