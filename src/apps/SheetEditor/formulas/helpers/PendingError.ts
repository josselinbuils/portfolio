import { type FormulaNode } from './FormulaNode';

/** Thrown when a formula reads cells that have to be calculated first. */
export class PendingError extends Error {
  // Shared to be fast, as it is caught before the next one
  private static readonly instance = new PendingError();

  nodes: readonly FormulaNode[] = [];

  static get(nodes: readonly FormulaNode[]): PendingError {
    PendingError.instance.nodes = nodes;

    return PendingError.instance;
  }
}
