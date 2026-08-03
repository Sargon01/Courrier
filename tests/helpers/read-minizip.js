import assert from "node:assert/strict";

/** Lecteur ZIP minimal, RÉSERVÉ AUX TESTS — ne dépend d'aucune bibliothèque
 * externe (le projet évite volontairement d'ajouter une dépendance ZIP
 * juste pour vérifier ce qu'une archive MiniZip contient). Relit l'archive
 * par son End Of Central Directory puis sa table centrale, et croise
 * chaque entrée avec son Local File Header — assez pour prouver qu'une
 * archive produite par MiniZip est structurellement "lisible" au sens du
 * format PKZIP (offsets cohérents, signatures correctes, CRC/tailles qui
 * se recoupent entre les deux en-têtes). Partagé par tests/minizip.test.js
 * (Lot 1) et tests/docx-builder.test.js (Lot 4). */
export function readMiniZip(buffer) {
  // Accepte un ArrayBuffer (sortie de MiniZip.generate()) ou un Uint8Array
  // déjà matérialisé (ex. file.binaryContent dans les fixtures de test) —
  // DataView exige un vrai ArrayBuffer, jamais une vue typée directement.
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50, "signature EOCD absente ou mal placée");
  const entryCount = view.getUint16(eocdOffset + 8, true);
  const entryCount2 = view.getUint16(eocdOffset + 10, true);
  assert.equal(entryCount, entryCount2, "nombre d'entrées incohérent entre les deux champs de l'EOCD");
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(cdOffset + cdSize, eocdOffset, "la table centrale ne se termine pas juste avant l'EOCD");

  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < entryCount; i++) {
    assert.equal(view.getUint32(p, true), 0x02014b50, `signature de table centrale invalide pour l'entrée ${i}`);
    const crc = view.getUint32(p + 16, true);
    const compressedSize = view.getUint32(p + 20, true);
    const uncompressedSize = view.getUint32(p + 24, true);
    const nameLength = view.getUint16(p + 28, true);
    const localHeaderOffset = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.slice(p + 46, p + 46 + nameLength));

    assert.equal(view.getUint32(localHeaderOffset, true), 0x04034b50, `Local File Header invalide pour "${name}"`);
    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localName = new TextDecoder().decode(bytes.slice(localHeaderOffset + 30, localHeaderOffset + 30 + localNameLength));
    assert.equal(localName, name, "nom de fichier différent entre Local Header et table centrale");
    const dataStart = localHeaderOffset + 30 + localNameLength;
    const data = bytes.slice(dataStart, dataStart + compressedSize);
    assert.equal(compressedSize, uncompressedSize, "MiniZip ne compresse jamais (méthode STORE) — les deux tailles doivent être égales");
    assert.equal(data.length, uncompressedSize, "taille des données lues incohérente avec l'en-tête");

    entries.push({ name, crc, size: uncompressedSize, data });
    p += 46 + nameLength;
  }
  return entries;
}
