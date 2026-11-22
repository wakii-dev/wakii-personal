// WizardApi — transport cho authoring wizard v1 (S3a-T3). Hai impl:
//   createHttpWizardApi — map URL từ WizardConfig.api (contracts/exams authoring
//     surface trên exams-svc, future) qua fe-shared ApiClient; endpoint không
//     khai trong config → THROW LOUD khi gọi (không silent-call nhầm URL).
//   InMemoryWizardApi — state trong RAM: demo standalone (:4004) + vitest.
//     Enforce governance NGHIÊM (applyReviewAction từ @wakii/fe-shared/question-editor)
//     nên test wizard chạy đúng luật state machine, không phải mock giả luật.
import { ApiClient } from '@wakii/fe-shared';
import {
  applyLegacyImportPublish,
  applyReviewAction,
  createRevision,
  initialReviewState,
  revertToRevision,
  ReviewStateError,
  type Actor,
  type AuditEvent,
  type ContentStatus,
  type PublishTarget,
  type Revision,
} from '@wakii/fe-shared/question-editor';
import type { AnyQuestion } from '@wakii/fe-shared/question';
import type { BasicInfo, ExcelImportApi, ImportJob, ResolvedWizardConfig } from '@wakii/fe-shared/question-editor';

import type { EditLockApi, LockHolder } from '@wakii/fe-shared/question-editor';

// ── Models ──────────────────────────────────────────────────────────────────

/** Nội dung 1 section đang soạn — snapshot của 1 revision. */
export interface SectionDraft {
  basicInfo: BasicInfo;
  /** Passage (reading) / script (listening) — cấp section, questions tham chiếu. */
  passage: { title: string; paragraphs: string[] };
  questions: AnyQuestion[];
}

export interface WizardResource {
  id: string;
  content: SectionDraft;
  status: ContentStatus;
  audit: AuditEvent[];
  revisions: Array<Revision<SectionDraft>>;
  lock?: LockHolder;
}

export interface WizardApi extends EditLockApi, ExcelImportApi {
  create(input: { basicInfo: BasicInfo; market?: string }, actor: Actor): Promise<{ id: string }>;
  /** Save = revision mới (F20: revision mỗi save — KHÔNG ghi đè). */
  update(id: string, content: SectionDraft, actor: Actor, note?: string): Promise<{ revisionId: string }>;
  publish(id: string, target: PublishTarget, actor: Actor): Promise<{ ok: true }>;
  submitReview(id: string, actor: Actor): Promise<{ ok: true }>;
  approve(id: string, actor: Actor, note?: string): Promise<{ ok: true }>;
  reject(id: string, actor: Actor, reason: string): Promise<{ ok: true }>;
  listRevisions(id: string): Promise<Array<Revision<SectionDraft>>>;
  /** Revert = revision MỚI (draft) từ snapshot cũ — không ghi đè (F24). */
  revert(id: string, revisionId: string, actor: Actor): Promise<{ revisionId: string }>;
  detail(id: string): Promise<WizardResource>;
  /** selectExisting / assembler — valid-for-pick search (S0.5 contract seed). */
  searchExisting(query: string): Promise<AnyQuestion[]>;
}

// ── HTTP impl (config.api map — URL ':id' template) ─────────────────────────

function resolveUrl(template: string, id: string): string {
  return template.replaceAll(':id', id);
}

export class MissingEndpointError extends Error {
  constructor(action: string) {
    super(`WizardConfig.api thiếu URL cho "${action}" — bổ sung config hoặc dùng transport khác`);
    this.name = 'MissingEndpointError';
  }
}

export function createHttpWizardApi(config: ResolvedWizardConfig, client: ApiClient): WizardApi {
  const need = (url: string | undefined, action: string): string => {
    if (!url) throw new MissingEndpointError(action);
    return url;
  };
  return {
    async create(input) {
      return client.post(need(config.api.create, 'create'), input);
    },
    async update(id, content, actor, note) {
      // setup/save = PATCH (Simulation B step 4 — PUT …/setup/save legacy;
      // ApiClient chỉ có get/post/patch/delete — patch là verb tương đương).
      return client.patch(need(config.api.update, 'update'), { content, actorId: actor.id, note });
    },
    async publish(id, target, actor) {
      return client.post(need(config.api.publish, 'publish'), { target, actorId: actor.id });
    },
    async submitReview(id, actor) {
      return client.post(need(config.api.submitReview, 'submitReview'), { actorId: actor.id });
    },
    async approve(id, actor, note) {
      return client.post(need(config.api.approve, 'approve'), { actorId: actor.id, note });
    },
    async reject(id, actor, reason) {
      return client.post(need(config.api.reject, 'reject'), { actorId: actor.id, reason });
    },
    async listRevisions(id) {
      return client.get(need(config.api.history, 'history'));
    },
    async revert(id, revisionId, actor) {
      return client.post(need(config.api.history, 'revert'), { revisionId, actorId: actor.id });
    },
    async detail(id) {
      return client.get(need(config.api.detail, 'detail'));
    },
    async searchExisting(query) {
      return client.get(`${need(config.api.search, 'search')}?q=${encodeURIComponent(query)}`);
    },
    async acquireLock(resourceId, userId) {
      return client.post(need(config.api.lock, 'lock'), { userId });
    },
    async heartbeatLock(resourceId, userId) {
      return client.post(need(config.api.heartbeat, 'heartbeat'), { userId });
    },
    async releaseLock(resourceId, userId) {
      await client.delete(`${need(config.api.unlock, 'unlock')}?userId=${encodeURIComponent(userId)}`);
      return undefined;
    },
    async importExcel(payload) {
      return client.post(need(config.api.importExcel, 'importExcel'), payload);
    },
    async importStatus(jobId) {
      return client.get(need(config.api.importStatus, 'importStatus').replaceAll(':jobId', jobId));
    },
  };
}

// ── In-memory impl (demo + tests — governance thật, không phải mock luật) ────

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq.toString().padStart(4, '0')}`;
}

export interface InMemoryWizardApiOptions {
  /** Seed content cho create — demo chọn đề IELTS có sẵn passage. */
  seed?: Partial<SectionDraft>;
  existing?: AnyQuestion[];
  /** Delay poll import (ms) — demo queue mode nhìn thấy nhịp poll. */
  importLatencyMs?: number;
}

export class InMemoryWizardApi implements WizardApi {
  private resources = new Map<string, WizardResource>();
  private jobs = new Map<string, ImportJob>();
  private existing: AnyQuestion[];
  private importLatencyMs: number;
  private seed: Partial<SectionDraft>;

  constructor(opts: InMemoryWizardApiOptions = {}) {
    this.existing = opts.existing ?? [];
    this.importLatencyMs = opts.importLatencyMs ?? 0;
    this.seed = opts.seed ?? {};
  }

  private resource(id: string): WizardResource {
    const r = this.resources.get(id);
    if (!r) throw new Error(`resource ${id} không tồn tại`);
    return r;
  }

  async create(input: { basicInfo: BasicInfo; market?: string }, actor: Actor) {
    const id = nextId('sec');
    const state = initialReviewState(actor);
    const content: SectionDraft = {
      basicInfo: input.basicInfo,
      passage: this.seed.passage ?? { title: '', paragraphs: [''] },
      questions: this.seed.questions ? [...this.seed.questions] : [],
    };
    const rev = createRevision<SectionDraft>({
      n: 1,
      authorId: actor.id,
      status: state.status,
      snapshot: structuredClone(content),
      note: 'create',
    });
    this.resources.set(id, {
      id,
      content,
      status: state.status,
      audit: state.audit,
      revisions: [rev],
    });
    return { id };
  }

  async update(id: string, content: SectionDraft, actor: Actor, note?: string) {
    const r = this.resource(id);
    r.content = structuredClone(content);
    const rev = createRevision<SectionDraft>({
      n: r.revisions.length + 1,
      authorId: actor.id,
      status: r.status,
      snapshot: structuredClone(content),
      note,
    });
    r.revisions.push(rev);
    return { revisionId: rev.id };
  }

  async publish(id: string, target: PublishTarget, actor: Actor) {
    const r = this.resource(id);
    const next =
      r.status === 'draft'
        ? // reviewMode legacy-import — map publish → approved (ADR-0019);
          // wizard gọi publish() trên draft CHỈ xảy ra ở chế độ này.
          applyLegacyImportPublish({ status: r.status, audit: r.audit }, actor)
        : applyReviewAction({ status: r.status, audit: r.audit }, 'publish', actor, { publishFor: target });
    r.status = next.status;
    r.audit = next.audit;
    return { ok: true as const };
  }

  async submitReview(id: string, actor: Actor) {
    return this.act(id, 'submit_review', actor);
  }

  async approve(id: string, actor: Actor, note?: string) {
    return this.act(id, 'approve', actor, { reason: note });
  }

  async reject(id: string, actor: Actor, reason: string) {
    return this.act(id, 'reject', actor, { reason });
  }

  private act(
    id: string,
    action: 'submit_review' | 'approve' | 'reject',
    actor: Actor,
    extra?: { reason?: string },
  ) {
    const r = this.resource(id);
    try {
      const next = applyReviewAction({ status: r.status, audit: r.audit }, action, actor, extra);
      r.status = next.status;
      r.audit = next.audit;
      return Promise.resolve({ ok: true as const });
    } catch (err) {
      if (err instanceof ReviewStateError) throw err;
      throw err;
    }
  }

  async listRevisions(id: string) {
    return [...this.resource(id).revisions];
  }

  async revert(id: string, revisionId: string, actor: Actor) {
    const r = this.resource(id);
    const target = r.revisions.find((rev) => rev.id === revisionId);
    if (!target) throw new Error(`revision ${revisionId} không tồn tại`);
    const rev = revertToRevision(r.revisions, target, actor.id);
    r.revisions.push(rev);
    r.content = structuredClone(target.snapshot);
    r.status = 'draft';
    return { revisionId: rev.id };
  }

  async detail(id: string) {
    return { ...this.resource(id) };
  }

  async searchExisting(query: string) {
    const q = query.trim().toLowerCase();
    if (!q) return [...this.existing];
    return this.existing.filter((question) => JSON.stringify(question).toLowerCase().includes(q));
  }

  // EditLockApi — 1 lock/resource, TTL bằng heartbeat (stale = ai cũng acquire được)
  async acquireLock(resourceId: string, userId: string) {
    const r = this.resources.get(resourceId);
    if (!r) return { acquired: false, holder: undefined };
    if (r.lock && r.lock.userId !== userId) return { acquired: false, holder: r.lock };
    r.lock = { userId, since: new Date().toISOString() };
    return { acquired: true };
  }

  async heartbeatLock(resourceId: string, userId: string) {
    const r = this.resources.get(resourceId);
    if (!r) return { held: false };
    if (!r.lock || r.lock.userId !== userId) return { held: false, holder: r.lock };
    r.lock = { userId, since: new Date().toISOString() };
    return { held: true };
  }

  async releaseLock(resourceId: string, userId: string) {
    const r = this.resources.get(resourceId);
    if (r?.lock?.userId === userId) r.lock = undefined;
  }

  // ExcelImportApi — queue mode giả lập xử lý async
  async importExcel(payload: { rows: unknown[]; mode: string }): Promise<ImportJob> {
    const jobId = nextId('job');
    const job: ImportJob = { jobId, status: payload.mode === 'queue' ? 'queued' : 'done', imported: (payload.rows as unknown[]).length };
    this.jobs.set(jobId, job);
    if (payload.mode === 'queue' && this.importLatencyMs > 0) {
      setTimeout(() => {
        job.status = 'done';
      }, this.importLatencyMs);
    }
    return { ...job };
  }

  async importStatus(jobId: string): Promise<ImportJob> {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`job ${jobId} không tồn tại`);
    return { ...job };
  }
}
