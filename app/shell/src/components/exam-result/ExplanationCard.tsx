// ExplanationCard — khối "đáp án + giải thích" dưới mỗi câu (port doltech
// ExplanationWithSummaryDetail → SingleChoiceExplanationSummaryAndDetail /
// paraphrasing/ExplanationCard — bản NON-GATED; `locked` là placeholder cho
// premium gating variant NonPremiumExplanationSummaryAndDetail).
//
// Spec doltech: header section "GIẢI THÍCH CÂU {n}" (blue100, 700 14/20);
// card explanation radius 16, viền neutral20, shadow neutralShadowToBot1,
// header card = icon + title semi-bold/14 black100.
import type { ReactNode } from 'react';
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';

const headerTitleStyle: React.CSSProperties = {
  color: colorsV2.blue100,
  fontWeight: 700,
  fontSize: 14,
  lineHeight: '20px',
};

function ExplanationCardShell({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section
      className="explanation-card"
      style={{
        background: colorsV2.white100,
        borderRadius: 16,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: colorsV2.neutral20,
        boxShadow: shadows.neutralShadowToBot1,
        overflow: 'hidden',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '12px 16px',
          borderBottom: `1px solid ${colorsV2.neutral10}`,
        }}
      >
        {title}
      </header>
      <div style={{ padding: '12px 16px', fontSize: 14, lineHeight: '22px', color: colorsV2.neutralPrimary }}>
        {children}
      </div>
    </section>
  );
}

const cardTitleStyle: React.CSSProperties = {
  fontWeight: 600,
  fontSize: 14,
  lineHeight: '20px',
  color: colorsV2.black100,
};

export interface ExplanationCardProps {
  /** Số câu cho header "GIẢI THÍCH CÂU {no}". */
  no?: number;
  /** Đáp án đúng (string hiển thị) — bỏ qua nếu không có. */
  correctAnswer?: string;
  /** Text giải thích chi tiết — không có → hint mờ. */
  explanation?: string;
  /** Placeholder premium gating (NonPremium variant doltech) — true → khoá. */
  locked?: boolean;
}

/** Icon idea — thay IconSystemV2AiFeatureAiIdea doltech (glyph đèn). */
function IdeaIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke={colorsV2.neutralPrimary}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.3 1 2.1h5c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </svg>
  );
}

/** Icon khoá — IconSystemV2IconsEssentialLockLockTemp doltech. */
function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke={colorsV2.neutralPrimary}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x={5} y={11} width={14} height={9} rx={2} />
      <path d="M8 11V8a4 4 0 1 1 8 0v3" />
    </svg>
  );
}

export function ExplanationCard({ no, correctAnswer, explanation, locked = false }: ExplanationCardProps) {
  const hasContent = Boolean(correctAnswer || explanation);
  return (
    <div className="explanation-summary-detail" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h4 className="section-test-header" style={{ ...headerTitleStyle, margin: 0 }}>
        GIẢI THÍCH CÂU {no}
      </h4>

      {locked ? (
        // NonPremium placeholder — doltech thay card bằng promo khoá; ở đây chỉ
        // thông báo khoá (gating logic lands cùng premium store).
        <ExplanationCardShell
          title={
            <>
              <LockIcon />
              <span style={cardTitleStyle}>Giải thích chi tiết</span>
            </>
          }
        >
          <p style={{ margin: 0, color: colorsV2.neutralSecondary }} data-testid="explanation-locked">
            Giải thích chi tiết đang bị khoá (premium).
          </p>
        </ExplanationCardShell>
      ) : (
        <>
          {correctAnswer ? (
            <ExplanationCardShell
              title={
                <>
                  <IdeaIcon />
                  <span style={cardTitleStyle}>Đáp án</span>
                </>
              }
            >
              <p
                style={{
                  margin: 0,
                  fontWeight: 600,
                  color: colorsV2.green100,
                  wordBreak: 'break-word',
                }}
                data-testid="explanation-correct-answer"
              >
                {correctAnswer}
              </p>
            </ExplanationCardShell>
          ) : null}

          <ExplanationCardShell
            title={
              <>
                <IdeaIcon />
                <span style={cardTitleStyle}>Giải thích chi tiết</span>
              </>
            }
          >
            {explanation ? (
              <p style={{ margin: 0, whiteSpace: 'pre-line' }} data-testid="explanation-detail">
                {explanation}
              </p>
            ) : (
              // wakii perQuestion chưa mang explanation (exams.yaml QuestionResult)
              // — giữ khung parity, hint mờ thay cho empty.
              <p style={{ margin: 0, color: colorsV2.neutralSecondary }} data-testid="explanation-empty">
                {hasContent ? '' : 'Chưa có giải thích cho câu hỏi này.'}
              </p>
            )}
          </ExplanationCardShell>
        </>
      )}
    </div>
  );
}
