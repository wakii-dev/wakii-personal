// lms.ts — CRUD 4 entity (courses/classes/assignments/memories) theo
// contracts/openapi/lms.yaml (operationId mirror). Route registration generic —
// store LmsStore đã mang toàn bộ luật validate (store.memory.ts / repo.pg.ts,
// 1 nguồn luật cho mock + DB). Query parsing đúng contract: page 1-based
// default 1, size 1..100 default 20; filter keys khác nhau theo entity.
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import { HttpError, type LmsStore, type ListQuery } from '../repo.js';

function parseListQuery(raw: Record<string, unknown>): ListQuery {
  const page = Number(raw.page ?? '1');
  const size = Number(raw.size ?? '20');
  const str = (k: string): string | undefined => {
    const v = raw[k];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
  };
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    size: Number.isInteger(size) && size >= 1 && size <= 100 ? size : 20,
    courseId: str('courseId'),
    subClassKey: str('subClassKey'),
    status: str('status'),
    type: str('type'),
  };
}

interface EntityOps<T> {
  list: (q: ListQuery) => Promise<{ items: T[]; totalElements: number }>;
  create: (input: Record<string, unknown>) => Promise<T>;
  get: (id: string) => Promise<T>;
  update: (id: string, patch: Record<string, unknown>) => Promise<T>;
  remove: (id: string) => Promise<void>;
}

/** Route shape chung: GET list (paged) + POST (201) + GET/PATCH/DELETE theo id. */
function registerCrud(app: FastifyInstance, guard: ReturnType<typeof requireAuth>, ops: EntityOps<unknown>): void {
  app.get('/', { preHandler: [guard] }, async (request) => {
    return ops.list(parseListQuery(request.query as Record<string, unknown>));
  });

  app.post('/', { preHandler: [guard] }, async (request, reply) => {
    const body = request.body;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'body phải là JSON object');
    }
    reply.status(201);
    return ops.create(body as Record<string, unknown>);
  });

  app.get('/:id', { preHandler: [guard] }, async (request) => {
    return ops.get((request.params as { id: string }).id);
  });

  app.patch('/:id', { preHandler: [guard] }, async (request) => {
    const body = request.body;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'body phải là JSON object');
    }
    return ops.update((request.params as { id: string }).id, body as Record<string, unknown>);
  });

  app.delete('/:id', { preHandler: [guard] }, async (_request, reply) => {
    await ops.remove((_request.params as { id: string }).id);
    reply.status(204);
    return null;
  });
}

export function registerLmsRoutes(app: FastifyInstance, opts: { jwtSecret: string; store: LmsStore }): void {
  const guard = requireAuth(opts.jwtSecret);
  const s = opts.store;

  app.register(
    async (courses) => {
      registerCrud(courses, guard, {
        list: (q) => s.listCourses(q),
        create: (b) => s.createCourse(b as never),
        get: (id) => s.getCourse(id),
        update: (id, p) => s.updateCourse(id, p as never),
        remove: (id) => s.deleteCourse(id),
      });
    },
    { prefix: '/v1/courses' },
  );
  app.register(
    async (classes) => {
      registerCrud(classes, guard, {
        list: (q) => s.listClasses(q),
        create: (b) => s.createClass(b as never),
        get: (id) => s.getClass(id),
        update: (id, p) => s.updateClass(id, p as never),
        remove: (id) => s.deleteClass(id),
      });
    },
    { prefix: '/v1/classes' },
  );
  app.register(
    async (assignments) => {
      registerCrud(assignments, guard, {
        list: (q) => s.listAssignments(q),
        create: (b) => s.createAssignment(b as never),
        get: (id) => s.getAssignment(id),
        update: (id, p) => s.updateAssignment(id, p as never),
        remove: (id) => s.deleteAssignment(id),
      });
    },
    { prefix: '/v1/assignments' },
  );
  app.register(
    async (memories) => {
      registerCrud(memories, guard, {
        list: (q) => s.listMemories(q),
        create: (b) => s.createMemory(b as never),
        get: (id) => s.getMemory(id),
        update: (id, p) => s.updateMemory(id, p as never),
        remove: (id) => s.deleteMemory(id),
      });
    },
    { prefix: '/v1/memories' },
  );
}
