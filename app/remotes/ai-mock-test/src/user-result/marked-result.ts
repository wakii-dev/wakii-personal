// HOI-14 — Mapper job grading → marked result cho result UI (port view-model
// doltech AiMockTestResultModel.markedResult: scores[] + comments[] +
// answerSuggestion; visual language StudentVirtualExamMarkedSingleMode: band
// overall + per-criteria). Provider fake S1 chỉ có score/subscores thô 0–100 →
// fallback map sang band IELTS + nhãn tiếng Việt (SUBSCORE_LABELS của trang S1,
// không tự bịa tên tiêu chí IELTS cho dữ liệu không có).
import type { GradingJob, GradingJobResult, ImprovementStepInput, VocabItemInput } from '../api';
import {
  CRITERIA_ORDER,
  IELTS_CRITERIA_NAME,
  percentToBand,
  roundDownHalf,
  type AiMockTestSkill,
} from '../do-test/model';

/** Nhãn subscore của provider fake (mirror AiMockTestPage SUBSCORE_LABELS). */
const SUBSCORE_LABELS: Record<string, string> = {
  accuracy: 'Độ chính xác',
  fluency: 'Trôi chảy',
  coherence: 'Mạch lạc',
};

export interface MarkedCriteriaScore {
  /** Mã tiêu chí (TA/CC/LR/GRA · FC/LR/GRA/P — hoặc key subscore của provider). */
  name: string;
  /** Tên hiển thị (IELTS_CRITERIA_NAME hoặc nhãn subscore). */
  label: string;
  /** Band IELTS 0–9 (nửa đơn vị). */
  band: number;
  /** Điểm thô provider 0–100 của tiêu chí (chỉ có ở đường fallback subscores). */
  rawPercent?: number;
}

export interface MarkedCriteriaComment {
  name: string;
  label: string;
  comment: string;
}

/** View-model result cho AiWritingResult / AiSpeakingResult. */
export interface MarkedResult {
  /** Band tổng (doltech: roundDownHalf(mean các tiêu chí)). */
  overallBand: number;
  /** Điểm thô provider 0–100 (hiển thị phụ). */
  overallRawPercent: number | undefined;
  criteria: MarkedCriteriaScore[];
  comments: MarkedCriteriaComment[];
  answerSuggestion: string | undefined;
  improvementSteps: ImprovementStepInput[];
  vocabList: VocabItemInput[];
  provider: string | undefined;
}

/** Sắp xếp criteria theo thứ tự chuẩn của skill; key lạ đẩy xuống cuối. */
function orderCriteria<T extends { name: string }>(items: T[], skill: AiMockTestSkill): T[] {
  const order = CRITERIA_ORDER[skill];
  return [...items].sort((a, b) => {
    const ia = order.indexOf(a.name);
    const ib = order.indexOf(b.name);
    return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib);
  });
}

/** Map GradingJob done → MarkedResult. Xửp 2 nguồn criteria:
 * 1) result.criteria (provider enriched — band sẵn, nhãn IELTS);
 * 2) fallback subscores thô (fake S1) → band = percentToBand, nhãn tiếng Việt. */
export function mapJobToMarkedResult(job: GradingJob, skill: AiMockTestSkill): MarkedResult {
  const result: GradingJobResult | undefined = job.result;

  const criteria: MarkedCriteriaScore[] = result?.criteria
    ? Object.entries(result.criteria).map(([name, band]) => ({
        name,
        label: IELTS_CRITERIA_NAME[name] ?? name,
        band,
      }))
    : Object.entries(result?.subscores ?? {}).map(([name, percent]) => ({
        name,
        label: SUBSCORE_LABELS[name] ?? name,
        band: percentToBand(percent),
        rawPercent: percent,
      }));

  const ordered = orderCriteria(criteria, skill);
  const overallBand = ordered.length
    ? roundDownHalf(ordered.reduce((sum, c) => sum + c.band, 0) / ordered.length)
    : 0;

  const comments: MarkedCriteriaComment[] = Object.entries(result?.comments ?? {})
    .map(([name, comment]) => ({ name, label: IELTS_CRITERIA_NAME[name] ?? name, comment }))
    .filter((c) => c.comment);

  return {
    overallBand,
    overallRawPercent: result?.score,
    criteria: ordered,
    comments: orderCriteria(comments, skill),
    answerSuggestion: result?.answerSuggestion,
    improvementSteps: result?.improvementSteps ?? [],
    vocabList: result?.vocabList ?? [],
    provider: job.provider,
  };
}
