// repo.pg.ts — pg implementation of ItemsRepo. Table identifier is generated
// (schema-per-service: `ai_grading_svc.ai_grading_svc_items`) and asserted to a safe charset — identifiers are
// interpolated (SQL identifiers cannot be bound as parameters), values always are.
import type { Pool, PoolClient } from 'pg';
import type { Item, ItemPage, ItemsRepo } from './repo.js';

interface ItemRow {
  id: string;
  name: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function toItem(row: ItemRow): Item {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export class PgItemsRepo implements ItemsRepo {
  private readonly pool: Pool;
  private readonly table: string;

  constructor(pool: Pool, table: string) {
    // identifier guard — the table name comes from generation, assert anyway
    if (!/^[a-z0-9_]+(\.[a-z0-9_]+)?$/.test(table)) {
      throw new Error('invalid table identifier: ' + table);
    }
    this.pool = pool;
    this.table = table;
  }

  async list(limit: number, offset: number): Promise<ItemPage> {
    const rows = await this.pool.query<ItemRow>(
      'SELECT id, name, created_at "createdAt", updated_at "updatedAt" FROM ' +
        this.table +
        ' ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset],
    );
    const total = await this.pool.query<{ count: string }>('SELECT count(*) FROM ' + this.table);
    return { items: rows.rows.map(toItem), total: Number(total.rows[0].count) };
  }

  async get(id: string): Promise<Item | null> {
    const rows = await this.pool.query<ItemRow>(
      'SELECT id, name, created_at "createdAt", updated_at "updatedAt" FROM ' + this.table + ' WHERE id = $1',
      [id],
    );
    return rows.rows[0] ? toItem(rows.rows[0]) : null;
  }

  async create(name: string): Promise<Item> {
    const rows = await this.pool.query<ItemRow>(
      'INSERT INTO ' +
        this.table +
        ' (name) VALUES ($1) RETURNING id, name, created_at "createdAt", updated_at "updatedAt"',
      [name],
    );
    return toItem(rows.rows[0]);
  }

  async update(id: string, name: string): Promise<Item | null> {
    const rows = await this.pool.query<ItemRow>(
      'UPDATE ' +
        this.table +
        ' SET name = $2, updated_at = now() WHERE id = $1 RETURNING id, name, created_at "createdAt", updated_at "updatedAt"',
      [id, name],
    );
    return rows.rows[0] ? toItem(rows.rows[0]) : null;
  }

  async remove(id: string): Promise<boolean> {
    const rows = await this.pool.query('DELETE FROM ' + this.table + ' WHERE id = $1 RETURNING id', [id]);
    return (rows.rowCount ?? 0) > 0;
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }
}

/** Exported for shutdown paths that need the raw pool/client. */
export type { PoolClient };
