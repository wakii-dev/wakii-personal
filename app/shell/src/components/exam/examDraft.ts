// examDraft — persist bản nháp làm bài (resume flow, WEAVER port doltech
// ContinueOrStartoverModal + updateUserTestProgress). Wakii contract chưa có
// progress endpoint (doltech gọi updateUserTestProgress) → draft localStorage
// keyed theo formId; khi S3a thêm API thì thay implementation, giữ interface.
export interface ExamDraft {
  formId: string;
  /** Renderer-shape answers (chưa qua toContractValue). */
  answers: Record<string, unknown>;
  /** markedForReview flags — doltech question.markedForReview. */
  flags: Record<string, boolean>;
  sectionIndex: number;
  questionIndex: number;
  /** Giây còn lại từng section countdown (reading) — key = section id. */
  remainingBySection: Record<string, number>;
  savedAt: number;
}

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24h — draft cũ bỏ qua

function keyOf(formId: string): string {
  return `wakii-exam-draft-${formId}`;
}

export function loadExamDraft(formId: string): ExamDraft | null {
  try {
    const raw = window.localStorage.getItem(keyOf(formId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExamDraft;
    if (
      !parsed ||
      parsed.formId !== formId ||
      typeof parsed.savedAt !== 'number' ||
      Date.now() - parsed.savedAt > DRAFT_TTL_MS ||
      typeof parsed.sectionIndex !== 'number' ||
      typeof parsed.questionIndex !== 'number' ||
      typeof parsed.answers !== 'object'
    ) {
      window.localStorage.removeItem(keyOf(formId));
      return null;
    }
    return { ...parsed, flags: parsed.flags ?? {}, remainingBySection: parsed.remainingBySection ?? {} };
  } catch {
    return null; // JSON hỏng / localStorage bị chặn → coi như không có draft
  }
}

export function saveExamDraft(draft: ExamDraft): void {
  try {
    window.localStorage.setItem(keyOf(draft.formId), JSON.stringify(draft));
  } catch {
    // quota/private-mode — draft là best-effort, không phá flow làm bài
  }
}

export function clearExamDraft(formId: string): void {
  try {
    window.localStorage.removeItem(keyOf(formId));
  } catch {
    // best-effort
  }
}
