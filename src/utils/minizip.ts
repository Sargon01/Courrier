interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Contenu accepté par `MiniZip.addFile` — une chaîne (encodée en UTF-8)
 * ou des octets déjà prêts (image binaire, par exemple). `ArrayBuffer`
 * plutôt que `ArrayBufferLike` : exclut `SharedArrayBuffer`, que le
 * constructeur `Uint8Array` n'accepte pas en mode strict — l'original
 * (JavaScript non typé) ne faisait pas cette distinction, mais aucun
 * appelant réel de ce plugin ne fournit de `SharedArrayBuffer`. */
export type MiniZipContent = string | Uint8Array | ArrayBuffer;

/** Générateur ZIP minimal, non compressé (méthode STORE) — port fidèle de
 * `MiniZip` (reference/main.js lignes 114-156), typé mais **non
 * refactoré** : mêmes offsets, mêmes constantes, même ordre d'écriture.
 * Utilisée pour produire l'archive OOXML (.docx) au lot Export DOCX ; pas
 * encore branchée à ce lot (Lot 1 = utilitaire pur isolé, voir
 * RECONSTRUCTION_PLAN.md).
 *
 * Pas de support ZIP64, pas de compression (DEFLATE), pas de permissions
 * fichier — fidèle à l'original sur ces trois points (voir INVENTORY.md
 * §8). */
export class MiniZip {
  private files: ZipEntry[] = [];

  addFile(name: string, content: MiniZipContent): void {
    const data = typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content);
    this.files.push({ name, data });
  }

  private crc32(r: Uint8Array): number {
    const table: number[] = [];
    for (let a = 0; a < 256; a++) {
      let c = a;
      for (let e = 0; e < 8; e++) c = 1 & c ? 3988292384 ^ (c >>> 1) : c >>> 1;
      table[a] = c;
    }
    let n = -1;
    for (let t = 0; t < r.length; t++) n = (n >>> 8) ^ table[255 & (n ^ r[t])];
    return -1 ^ n;
  }

  generate(): ArrayBuffer {
    const parts: Uint8Array[] = [];
    const cd: Uint8Array[] = [];
    let offset = 0;

    for (const f of this.files) {
      const nameBytes = new TextEncoder().encode(f.name);
      const crc = this.crc32(f.data);
      const size = f.data.length;

      // Local File Header (signature 0x04034b50).
      const h = new Uint8Array(30 + nameBytes.length);
      const view = new DataView(h.buffer);
      view.setUint32(0, 0x04034b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(8, 0, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, size, true);
      view.setUint32(22, size, true);
      view.setUint16(26, nameBytes.length, true);
      h.set(nameBytes, 30);
      parts.push(h, f.data);

      // Central Directory File Header (signature 0x02014b50).
      const c = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(c.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      c.set(nameBytes, 46);
      cd.push(c);

      offset += h.length + size;
    }

    const cdOffset = offset;
    const cdSize = cd.reduce((s, p) => s + p.length, 0);

    // End Of Central Directory Record (signature 0x06054b50).
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, this.files.length, true);
    ev.setUint16(10, this.files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);

    const totalLen = offset + cdSize + 22;
    const out = new Uint8Array(totalLen);
    let p = 0;
    for (const part of parts) {
      out.set(part, p);
      p += part.length;
    }
    for (const c of cd) {
      out.set(c, p);
      p += c.length;
    }
    out.set(eocd, p);
    return out.buffer;
  }
}
