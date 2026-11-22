// repo.memory.ts — in-memory ItemsRepo used when the service has no database yet
// (also the shape of the unit-test fake). Swap for PgItemsRepo once --db is added.
import type { Item, ItemPage, ItemsRepo } from './repo.js';

export class MemoryItemsRepo implements ItemsRepo {
  private readonly store = new Map<string, Item>();

  async list(limit: number, offset: number): Promise<ItemPage> {
    const all = [...this.store.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { items: all.slice(offset, offset + limit), total: all.length };
  }

  async get(id: string): Promise<Item | null> {
    return this.store.get(id) ?? null;
  }

  async create(name: string): Promise<Item> {
    const now = new Date().toISOString();
    const item: Item = { id: crypto.randomUUID(), name, createdAt: now, updatedAt: now };
    this.store.set(item.id, item);
    return item;
  }

  async update(id: string, name: string): Promise<Item | null> {
    const item = this.store.get(id);
    if (!item) return null;
    item.name = name;
    item.updatedAt = new Date().toISOString();
    return item;
  }

  async remove(id: string): Promise<boolean> {
    return this.store.delete(id);
  }

  async ping(): Promise<void> {
    // no dependency yet — keep in sync with real deps once they land (rule 2)
  }
}
