// ResultScoreSidebar — sidebar trái màn kết quả (port doltech
// student-test-result/components/ResultScore.tsx + mở rộng band theo data wakii).
//
// Spec doltech (antd Progress circle): width 52 · strokeWidth 8 · strokeColor
// yellow100 · trailColor gray100 (opacity 0.1, stroke-width 6) · strokeLinecap
// round · showInfo false · percent = score/9*100 — text giữa `score.toFixed(1)`
// weight 900 16/24. Wakii: tự vẽ SVG cùng thông số (ui-kit Progress không nhận
// strokeColor) — mọi màu từ @wakii/fe-shared/dol-theme colorsV2.
import { colorsV2, typography, parseTypographyVariant } from '@wakii/fe-shared/dol-theme';
import type { SkillSummary } from './model';
import { formatBand } from './model';

/** Vòng tròn điểm — thông số 1:1 ResultScore doltech. */
export function ScoreCircle({ band }: { band: number | null }) {
  const value = band ?? 0;
  const percent = Math.min(100, Math.max(0, (value / 9) * 100));
  // viewBox 100 (antd circle convention): progress r=46 stroke 8, trail r=46
  // stroke 6 opacity 0.1 (override .ant-progress-circle-trail của doltech).
  const R = 46;
  const CIRC = 2 * Math.PI * R;
  return (
    <div
      className="result-score"
      style={{ position: 'relative', width: 52, height: 52, flexShrink: 0 }}
      role="img"
      aria-label={`Band ${formatBand(band)} trên 9`}
    >
      <svg width={52} height={52} viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx={50}
          cy={50}
          r={R}
          fill="none"
          stroke={colorsV2.gray100}
          strokeWidth={6}
          opacity={0.1}
        />
        <circle
          cx={50}
          cy={50}
          r={R}
          fill="none"
          stroke={colorsV2.yellow100}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - percent / 100)}
          transform="rotate(-90 50 50)"
          data-testid="score-circle-arc"
        />
      </svg>
      {/* .txt-score doltech: absolute inset-0 center, 900 16/24 */}
      <div
        className="txt-score"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          fontWeight: 900,
          fontSize: 16,
          lineHeight: '24px',
          color: colorsV2.neutralPrimary,
        }}
      >
        {formatBand(band)}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 500,
  color: colorsV2.neutralPrimary,
};
const dimStyle: React.CSSProperties = { fontSize: 14, lineHeight: '20px', color: colorsV2.neutralSecondary };

export interface ResultScoreSidebarProps {
  /** Band tổng 0–9 (scaled.overall — xem model.bandFromResult). */
  band: number | null;
  /** "Làm đúng X / Y" — footer/practice TestResultPracticeTestBottomInfo. */
  correctCount: number;
  totalCount: number;
  /** CEFR từ scaled (vd "B2") — hiện khi có. */
  cefr?: string | null;
  /** Band từng skill — dòng Reading/Listening… (scaled.skills). */
  skills?: SkillSummary[];
}

/** Sidebar trái: vòng điểm + band + per-skill. */
export function ResultScoreSidebar({ band, correctCount, totalCount, cefr, skills = [] }: ResultScoreSidebarProps) {
  const scoreVariant = parseTypographyVariant(typography.resultScore);
  const sectionVariant = parseTypographyVariant(typography.resultSection);
  return (
    <aside
      id="sidebar-left"
      aria-label="Điểm số"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: 16,
        background: colorsV2.white100,
        borderRadius: 16,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: colorsV2.neutral20,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <ScoreCircle band={band} />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span
            data-testid="band-overall"
            style={{
              fontWeight: scoreVariant.fontWeight,
              fontSize: scoreVariant.fontSize,
              lineHeight: `${scoreVariant.lineHeight}px`,
              color: colorsV2.neutralPrimary,
            }}
          >
            {formatBand(band)}
          </span>
          <span style={{ ...dimStyle }}>/ 9.0</span>
        </div>
        {cefr ? (
          <span
            style={{
              ...dimStyle,
              padding: '2px 10px',
              borderRadius: 999,
              background: colorsV2.yellow10,
              color: colorsV2.yellow120,
              fontWeight: 600,
            }}
          >
            CEFR {cefr}
          </span>
        ) : null}
      </div>

      <p style={{ ...dimStyle, textAlign: 'center' }}>
        Làm đúng{' '}
        <strong style={{ color: colorsV2.neutralPrimary }}>
          {correctCount} / {totalCount}
        </strong>{' '}
        câu
      </p>

      {skills.length > 0 && (
        <section aria-label="Band theo kỹ năng" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3
            style={{
              margin: 0,
              fontWeight: sectionVariant.fontWeight,
              fontSize: sectionVariant.fontSize,
              lineHeight: `${sectionVariant.lineHeight}px`,
              color: colorsV2.neutralPrimary,
            }}
          >
            Band theo kỹ năng
          </h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {skills.map((s) => (
              <li
                key={s.skill}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                data-testid={`skill-band-${s.skill}`}
              >
                <span style={{ ...labelStyle, textTransform: 'capitalize' }}>{s.skill}</span>
                <span style={{ ...dimStyle, fontVariantNumeric: 'tabular-nums' }}>
                  {s.pending ? 'Đang chờ AI' : `${formatBand(s.band)} (${s.correct}/${s.total})`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
