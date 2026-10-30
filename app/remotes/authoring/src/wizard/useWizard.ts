// useWizard — state của wizard v1 (S3a-T3): content draft + review state +
// revisions + step nav + autosave (Simulation B step 4: 15s, fail → giữ local
// + cảnh báo, F20) + edit-conflict lock. State nằm ở đây; steps là component
// thuần nhận (content, patch). Status/audit là TRUTH của api (sau mỗi review
// action đọc lại detail() — không tự bịa audit phía client).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  parseWizardConfig,
  type Actor,
  type AuditEvent,
  type BasicInfo,
  type ContentStatus,
  type LockHolder,
  type ResolvedWizardConfig,
  type WizardStep,
} from '@wakii/fe-shared/question-editor';
import type { AnyQuestion } from '@wakii/fe-shared/question';

import type { SectionDraft, WizardApi } from './wizard-api';

export const EMPTY_DRAFT: SectionDraft = {
  basicInfo: { title: '', description: '', skill: 'reading', durationMinutes: 0, level: '' },
  passage: { title: '', paragraphs: [''] },
  questions: [],
};

export interface UseWizardOptions {
  config: unknown;
  api: WizardApi;
  actor: Actor;
  /** resourceId đã có (mở section có sẵn) — undefined = tạo mới ở lần save đầu. */
  resourceId?: string;
}

export interface LockBinding {
  status: 'idle' | 'acquired' | 'held-by-other' | 'lost' | 'error';
  holder?: LockHolder;
}

export interface WizardModel {
  config: ResolvedWizardConfig;
  steps: WizardStep[];
  stepIdx: number;
  step: WizardStep;
  content: SectionDraft;
  status: ContentStatus;
  audit: AuditEvent[];
  dirty: boolean;
  saving: boolean;
  /** Thông báo autosave/save lỗi — content GIỮ LOCAL (F20: không mất). */
  saveError: string | null;
  lock: LockBinding;
  /** Bước hiện tại có hợp lệ để Next không — gate đơn giản theo step. */
  canGoNext: boolean;
  next: () => void;
  back: () => void;
  goto: (idx: number) => void;
  patchBasicInfo: (patch: Partial<BasicInfo>) => void;
  patchPassage: (patch: SectionDraft['passage']) => void;
  setQuestions: (questions: AnyQuestion[]) => void;
  addQuestion: (question: AnyQuestion) => void;
  replaceQuestion: (uuid: string, next: AnyQuestion) => void;
  removeQuestion: (uuid: string) => void;
  /** Save thủ công = revision mới (F20 — revision mỗi save). */
  save: (note?: string) => Promise<void>;
  submitForReview: () => Promise<void>;
  approve: () => Promise<void>;
  reject: (reason: string) => Promise<void>;
  publish: (target: { kind: 'cohort' | 'user' | 'listing'; ref: string }) => Promise<void>;
  created: boolean;
}

export function useWizard(opts: UseWizardOptions): WizardModel {
  const config = useMemo(() => parseWizardConfig(opts.config), [opts.config]);
  const api = opts.api;
  const actor = opts.actor;

  const [stepIdx, setStepIdx] = useState(0);
  const [content, setContent] = useState<SectionDraft>(EMPTY_DRAFT);
  const [status, setStatus] = useState<ContentStatus>('draft');
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [created, setCreated] = useState(Boolean(opts.resourceId));
  const [lock, setLock] = useState<LockBinding>({ status: 'idle' });
  const contentRef = useRef(content);
  contentRef.current = content;
  const resourceIdRef = useRef<string | undefined>(opts.resourceId);

  // Mở resource có sẵn → load content + status + audit từ server (mount)
  const initialResourceId = opts.resourceId;
  useEffect(() => {
    if (!initialResourceId) return;
    let disposed = false;
    void (async () => {
      try {
        const r = await api.detail(initialResourceId);
        if (disposed) return;
        resourceIdRef.current = r.id;
        setContent(r.content);
        setStatus(r.status);
        setAudit(r.audit);
        setCreated(true);
      } catch (err) {
        if (!disposed) setSaveError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      disposed = true;
    };
  }, [api, initialResourceId]);

  /** Đọc lại status + audit từ api — server là truth (audit chain ADR-0019). */
  const refreshReview = useCallback(async () => {
    if (!resourceIdRef.current) return;
    const r = await api.detail(resourceIdRef.current);
    setStatus(r.status);
    setAudit(r.audit);
  }, [api]);

  // ── Edit-conflict lock (single-user resource tracking — Simulation B step 4) ──
  useEffect(() => {
    if (!created || !resourceIdRef.current) {
      setLock({ status: 'idle' });
      return;
    }
    let disposed = false;
    let st: LockBinding['status'] = 'acquired';
    (async () => {
      try {
        const res = await api.acquireLock(resourceIdRef.current as string, actor.id);
        if (disposed) return;
        st = res.acquired ? 'acquired' : 'held-by-other';
        setLock({ status: st, holder: res.acquired ? undefined : res.holder });
      } catch {
        if (!disposed) setLock({ status: 'error' });
      }
    })();
    const timer = setInterval(() => {
      if (st !== 'acquired') return;
      void api
        .heartbeatLock(resourceIdRef.current as string, actor.id)
        .then((res) => {
          if (disposed) return;
          if (!res.held) {
            st = 'lost';
            setLock({ status: 'lost', holder: res.holder });
          }
        })
        .catch(() => undefined);
    }, 15_000);
    return () => {
      disposed = true;
      clearInterval(timer);
      if (st === 'acquired')
        void api.releaseLock(resourceIdRef.current as string, actor.id).catch(() => undefined);
    };
  }, [created, api, actor.id]);

  // ── Autosave (dirty → save 15s một lần; fail → giữ local + saveError) ─────
  const save = useCallback(
    async (note?: string) => {
      setSaving(true);
      setSaveError(null);
      try {
        if (!created) {
          const { id } = await api.create({ basicInfo: contentRef.current.basicInfo }, actor);
          resourceIdRef.current = id;
          setCreated(true);
        }
        await api.update(resourceIdRef.current as string, contentRef.current, actor, note);
        setDirty(false);
      } catch (err) {
        // KHÔNG mất nội dung — giữ local, surface lỗi (F20)
        setSaveError(err instanceof Error ? err.message : String(err));
      } finally {
        setSaving(false);
      }
    },
    [api, actor, created],
  );

  const autosaveMs = config.autosaveMs ?? 15_000;
  useEffect(() => {
    if (!dirty || lock.status !== 'acquired') return;
    const t = setTimeout(() => void save('autosave'), autosaveMs);
    return () => clearTimeout(t);
  }, [dirty, save, autosaveMs, lock.status]);

  // ── Content mutators (đánh dấu dirty — save tới autosave/manual) ──────────
  const mutate = useCallback((fn: (draft: SectionDraft) => SectionDraft) => {
    setContent((prev) => fn(prev));
    setDirty(true);
  }, []);

  const patchBasicInfo = useCallback(
    (patch: Partial<BasicInfo>) => mutate((d) => ({ ...d, basicInfo: { ...d.basicInfo, ...patch } })),
    [mutate],
  );
  const patchPassage = useCallback(
    (patch: SectionDraft['passage']) => mutate((d) => ({ ...d, passage: patch })),
    [mutate],
  );
  const setQuestions = useCallback(
    (questions: AnyQuestion[]) => mutate((d) => ({ ...d, questions })),
    [mutate],
  );
  const addQuestion = useCallback(
    (question: AnyQuestion) => mutate((d) => ({ ...d, questions: [...d.questions, question] })),
    [mutate],
  );
  const replaceQuestion = useCallback(
    (uuid: string, next: AnyQuestion) =>
      mutate((d) => ({
        ...d,
        questions: d.questions.map((question) => (question.uuid === uuid ? next : question)),
      })),
    [mutate],
  );
  const removeQuestion = useCallback(
    (uuid: string) => mutate((d) => ({ ...d, questions: d.questions.filter((q) => q.uuid !== uuid) })),
    [mutate],
  );

  // ── Review actions — qua api (governance thật), xong đọc lại truth ────────
  const runReview = useCallback(
    async (action: () => Promise<unknown>) => {
      await action();
      await refreshReview();
    },
    [refreshReview],
  );

  const submitForReview = useCallback(
    () => runReview(() => api.submitReview(resourceIdRef.current as string, actor)),
    [api, actor, runReview],
  );
  const approve = useCallback(
    () => runReview(() => api.approve(resourceIdRef.current as string, actor)),
    [api, actor, runReview],
  );
  const reject = useCallback(
    (reason: string) => runReview(() => api.reject(resourceIdRef.current as string, actor, reason)),
    [api, actor, runReview],
  );
  const publish = useCallback(
    (target: { kind: 'cohort' | 'user' | 'listing'; ref: string }) =>
      runReview(() => api.publish(resourceIdRef.current as string, target, actor)),
    [api, actor, runReview],
  );

  // ── Step gate — basicInfo cần title; content cần ≥1 question; còn lại mở ──
  const step = config.steps[stepIdx];
  const canGoNext = useMemo(() => {
    switch (step) {
      case 'basicInfo':
        return content.basicInfo.title.trim() !== '';
      case 'content':
      case 'selectExisting':
        return content.questions.length > 0;
      default:
        return true;
    }
  }, [step, content]);

  return {
    config,
    steps: config.steps,
    stepIdx,
    step,
    content,
    status,
    audit,
    dirty,
    saving,
    saveError,
    lock,
    canGoNext,
    next: () => canGoNext && setStepIdx((i) => Math.min(i + 1, config.steps.length - 1)),
    back: () => setStepIdx((i) => Math.max(i - 1, 0)),
    goto: (idx) => setStepIdx(Math.max(0, Math.min(idx, config.steps.length - 1))),
    patchBasicInfo,
    patchPassage,
    setQuestions,
    addQuestion,
    replaceQuestion,
    removeQuestion,
    save,
    submitForReview,
    approve,
    reject,
    publish,
    created,
  };
}
