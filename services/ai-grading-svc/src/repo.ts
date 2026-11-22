// repo.ts — repository contract for the default `items` resource. The route layer
// depends ONLY on this interface → unit tests inject an in-memory fake (pattern
// node-svc). Replace `name` with your real domain fields (contract-first: update
// contracts/openapi/ai-grading-svc.yaml FIRST, then this file).
export interface Item {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemPage {
  items: Item[];
  total: number;
}

export interface ItemsRepo {
  /** Paginated list — tasks pattern (?limit/&offset), newest first. */
  list(limit: number, offset: number): Promise<ItemPage>;
  get(id: string): Promise<Item | null>;
  create(name: string): Promise<Item>;
  /** Partial update — only `name` is patchable in the default resource. Missing id → null. */
  update(id: string, name: string): Promise<Item | null>;
  /** Missing id → false. */
  remove(id: string): Promise<boolean>;
  /** Readiness probe — SELECT 1 (conventions/02 rule 2). */
  ping(): Promise<void>;
}
