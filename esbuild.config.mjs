import esbuild from "esbuild";
import process from "node:process";
import { builtinModules } from "node:module";

// Les deux graphies doivent être externes : `require("fs")` comme
// `require("node:fs")`. builtinModules ne renvoie que la forme nue.
const builtins = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];

const prod = process.argv[2] === "production";

const options = {
  entryPoints: ["src/main.ts"],
  bundle: true,
  // "electron" est volontairement ABSENT de cette liste : Courrier ne doit
  // plus jamais dépendre d'Electron (voir INVENTORY.md §13/§14 — l'ancien
  // export PDF utilisait electron.remote, proscrit et remplacé par
  // window.print()). Si un `require('electron')` réapparaît un jour dans
  // src/, esbuild échouera à le bundler au lieu de le laisser passer
  // silencieusement comme externe : c'est le comportement voulu.
  external: ["obsidian", ...builtins],
  format: "cjs",
  target: "es2018",
  outfile: "main.js",
  sourcemap: prod ? false : "inline",
  minify: false, // code auditable — exigence de la revue Obsidian
  logLevel: "info"
};

if (prod) {
  await esbuild.build(options);
} else {
  const ctx = await esbuild.context(options);
  await ctx.watch();
}
