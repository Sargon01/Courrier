import { isOverdue, type CourrierIndexRow } from "./courrier-index.js";

export type CourrierDashboardFilter =
  | "all"
  | "to-send"
  | "waiting"
  | "overdue"
  | "incomplete";

export interface CourrierDashboardSummary {
  total: number;
  toSend: number;
  waiting: number;
  overdue: number;
  incomplete: number;
}

export function buildCourrierDashboardSummary(
  rows: readonly CourrierIndexRow[],
  today?: string,
): CourrierDashboardSummary {
  return {
    total: rows.length,
    toSend: rows.filter((row) => row.statut === "À envoyer").length,
    waiting: rows.filter((row) => row.statut === "En attente").length,
    overdue: rows.filter((row) => isOverdue(row, today)).length,
    incomplete: rows.filter((row) => row.incomplete).length,
  };
}

export function filterCourrierDashboardRows(
  rows: readonly CourrierIndexRow[],
  filter: CourrierDashboardFilter,
  today?: string,
): CourrierIndexRow[] {
  if (filter === "all") return [...rows];
  if (filter === "to-send") return rows.filter((row) => row.statut === "À envoyer");
  if (filter === "waiting") return rows.filter((row) => row.statut === "En attente");
  if (filter === "overdue") return rows.filter((row) => isOverdue(row, today));
  return rows.filter((row) => row.incomplete);
}
