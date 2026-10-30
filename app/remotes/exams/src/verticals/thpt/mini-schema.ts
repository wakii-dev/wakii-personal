// ─────────────────────────────────────────────────────────────────────────────
// Test helper — mini JSON-Schema validator (subset draft 2020-12 mà
// contracts/exams/schemas/thpt-grade.schema.json dùng).
//
// Vì sao không ajv: thêm dependency cho 1 schema tĩnh là overkill; subset cần
// đúng các keyword dưới đây. Golden test dùng nó để validate cả 4 definition
// qua JSON Schema contract — đó là chiều "sync" của contract-first (schema là
// nguồn sự thật, zod mirror phải tuân theo).
// ─────────────────────────────────────────────────────────────────────────────

type Schema = {
  type?: string;
  enum?: unknown[];
  required?: string[];
  properties?: Record<string, Schema>;
  additionalProperties?: boolean | Schema;
  items?: Schema;
  minItems?: number;
  uniqueItems?: boolean;
  minLength?: number;
  min?: number;
};

export class SchemaMismatch extends Error {}

function fail(path: string, message: string): never {
  throw new SchemaMismatch(`${path}: ${message}`);
}

export function assertJsonSchema(value: unknown, schema: Schema, path = '$'): void {
  if (schema.type) {
    const t = schema.type;
    const actual = Array.isArray(value) ? 'array' : typeof value;
    if (actual !== t) fail(path, `expected ${t}, got ${actual}`);
  }
  if (schema.enum && !schema.enum.includes(value)) {
    fail(path, `not in enum [${schema.enum.join(', ')}] — got ${JSON.stringify(value)}`);
  }
  if (typeof value === 'string' && schema.minLength !== undefined && value.length < schema.minLength) {
    fail(path, `shorter than minLength ${schema.minLength}`);
  }
  if (typeof value === 'number' && schema.min !== undefined && value < schema.min) {
    fail(path, `less than min ${schema.min}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      fail(path, `${value.length} items < minItems ${schema.minItems}`);
    }
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) {
      fail(path, 'items not unique');
    }
    if (schema.items) {
      value.forEach((item, i) => assertJsonSchema(item, schema.items as Schema, `${path}[${i}]`));
    }
    return;
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!(key in obj)) fail(path, `missing required "${key}"`);
    }
    const props = schema.properties ?? {};
    for (const [key, sub] of Object.entries(props)) {
      if (key in obj) assertJsonSchema(obj[key], sub, `${path}.${key}`);
    }
    const additional = schema.additionalProperties;
    if (additional === false) {
      const extra = Object.keys(obj).filter((k) => !(k in props));
      if (extra.length > 0) fail(path, `additional properties not allowed: ${extra.join(', ')}`);
    } else if (typeof additional === 'object') {
      for (const [key, val] of Object.entries(obj)) {
        if (!(key in props)) assertJsonSchema(val, additional, `${path}.${key}`);
      }
    }
  }
}
