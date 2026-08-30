import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildCourrierDashboardSummary, filterCourrierDashboardRows } = await import(
  modulePath("src/services/courrier-dashboard.js")
);
const { TFile } = await import("./helpers/fake-vault.js");

function row(path, values = {}) {
  return {
    file: new TFile(path, ""),
    modele: "administratif",
    modeleLabel: "Administratif",
    date: "2026-08-01",
    destinataire: values.destinataire ?? path,
    objet: "Objet",
    statut: values.statut ?? "Brouillon",
    ref: "",
    relance: values.relance ?? "",
    incomplete: values.incomplete ?? false,
  };
}

test("dashboard : calcule les cinq compteurs depuis les lignes sans déduplication", () => {
  const rows = [
    row("A.md", { statut: "À envoyer" }),
    row("B.md", { statut: "En attente", relance: "2026-01-01", incomplete: true }),
    row("C.md", { statut: "Répondu", relance: "2026-01-01" }),
    row("D.md", { incomplete: true }),
  ];

  assert.deepEqual(buildCourrierDashboardSummary(rows, "2026-08-30"), {
    total: 4,
    toSend: 1,
    waiting: 1,
    overdue: 1,
    incomplete: 2,
  });
});

test("dashboard : filtre chaque catégorie et retourne toujours un nouveau tableau", () => {
  const rows = [
    row("A.md", { statut: "À envoyer" }),
    row("B.md", { statut: "En attente", relance: "2026-01-01", incomplete: true }),
    row("C.md", { statut: "Répondu", relance: "2026-01-01" }),
    row("D.md", { incomplete: true }),
  ];

  const expected = {
    all: ["A.md", "B.md", "C.md", "D.md"],
    "to-send": ["A.md"],
    waiting: ["B.md"],
    overdue: ["B.md"],
    incomplete: ["B.md", "D.md"],
  };

  for (const [filter, paths] of Object.entries(expected)) {
    const result = filterCourrierDashboardRows(rows, filter, "2026-08-30");
    assert.deepEqual(result.map((item) => item.file.path), paths);
    assert.notEqual(result, rows);
  }
  assert.deepEqual(rows.map((item) => item.file.path), ["A.md", "B.md", "C.md", "D.md"]);
});
