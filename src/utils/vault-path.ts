import { normalizePath } from "obsidian";

export class UnsafeVaultPathError extends Error {}

function rejectTraversal(path: string): void {
  if (path.replace(/\\/g, "/").split("/").some((segment) => segment === "..")) {
    throw new UnsafeVaultPathError(`Chemin Vault invalide (hors du coffre) : "${path}"`);
  }
}

export function normalizeSafeVaultPath(path: string): string {
  if (path.includes("\0")) {
    throw new UnsafeVaultPathError(`Chemin Vault invalide (caractère nul) : "${path}"`);
  }
  if (
    path.startsWith("/")
    || path.startsWith("\\")
    || /^[a-zA-Z]:/.test(path)
    || /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(path)
  ) {
    throw new UnsafeVaultPathError(`Chemin Vault invalide (hors du coffre) : "${path}"`);
  }

  rejectTraversal(path);
  const normalized = normalizePath(path);
  rejectTraversal(normalized);
  return normalized;
}

export function tryNormalizeSafeVaultPath(path: string): string | null {
  try {
    return normalizeSafeVaultPath(path);
  } catch (error) {
    if (error instanceof UnsafeVaultPathError) return null;
    throw error;
  }
}
