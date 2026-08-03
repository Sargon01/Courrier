import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { MiniZip } = await import(modulePath("src/utils/minizip.js"));
const { readMiniZip } = await import("./helpers/read-minizip.js");

test("MiniZip : archive vide génère un buffer EOCD-seul, structurellement valide", () => {
  const zip = new MiniZip();
  const buffer = zip.generate();
  assert.equal(buffer.byteLength, 22, "une archive vide ne contient que l'EOCD (22 octets)");
  const entries = readMiniZip(buffer);
  assert.equal(entries.length, 0);
});

test("MiniZip : ajout de plusieurs fichiers, tous relus avec leur contenu exact", () => {
  const zip = new MiniZip();
  zip.addFile("[Content_Types].xml", "<Types/>");
  zip.addFile("_rels/.rels", "<Relationships/>");
  zip.addFile("word/document.xml", "<w:document/>");
  const entries = readMiniZip(zip.generate());

  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map((e) => e.name), ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]);
  assert.equal(new TextDecoder().decode(entries[0].data), "<Types/>");
  assert.equal(new TextDecoder().decode(entries[1].data), "<Relationships/>");
  assert.equal(new TextDecoder().decode(entries[2].data), "<w:document/>");
});

test("MiniZip : contenu binaire (Uint8Array) préservé octet pour octet", () => {
  const zip = new MiniZip();
  const binary = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // en-tête PNG
  zip.addFile("word/media/header.png", binary);
  const entries = readMiniZip(zip.generate());
  assert.deepEqual(Array.from(entries[0].data), Array.from(binary));
});

test("MiniZip : noms de fichiers UTF-8 (accents) préservés dans les deux en-têtes", () => {
  const zip = new MiniZip();
  zip.addFile("word/Modèle « spécial ».xml", "contenu");
  const entries = readMiniZip(zip.generate());
  assert.equal(entries[0].name, "word/Modèle « spécial ».xml");
});

test("MiniZip : génère un ZIP structurellement lisible (EOCD, table centrale et Local Headers cohérents)", () => {
  const zip = new MiniZip();
  zip.addFile("a.txt", "un");
  zip.addFile("b.txt", "deux");
  // readMiniZip lève une assertion à la moindre incohérence de structure —
  // ne pas lever ici EST le test.
  const entries = readMiniZip(zip.generate());
  assert.equal(entries.length, 2);
});

test("MiniZip : résultat stable pour les mêmes entrées (déterministe, pas d'horodatage ni d'aléatoire)", () => {
  const build = () => {
    const zip = new MiniZip();
    zip.addFile("[Content_Types].xml", "<Types/>");
    zip.addFile("word/document.xml", "<w:document><w:body>Texte</w:body></w:document>");
    return new Uint8Array(zip.generate());
  };
  const first = build();
  const second = build();
  assert.deepEqual(Array.from(first), Array.from(second));
});

test("MiniZip : CRC-32 correct pour un contenu connu (fonction crc32 exposée indirectement via la table centrale)", () => {
  const zip = new MiniZip();
  zip.addFile("test.txt", "test");
  const entries = readMiniZip(zip.generate());
  // CRC-32 de la chaîne ASCII "test" — valeur de référence connue et stable.
  assert.equal(entries[0].crc, 0xd87f7e0c);
});
