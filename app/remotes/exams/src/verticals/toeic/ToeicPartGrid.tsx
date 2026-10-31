// ─────────────────────────────────────────────────────────────────────────────
// HOI-7 — ToeicPartGrid: lưới chip Part 1–7 của TOEIC grid runner.
//
// UI/UX 1:1 doltech `do-toeic-entrance-test`:
//  - Chip states port từ QuickReview QuestionItem/ContentBox
//    (ToeicReadingFullTestPage + ListeningTOEICFullTestFooter popover):
//      · answered  → bg blue10, border 1px blue10, text blue100 (bold 14)
//      · answered + current → border 2px blue100
//      · current   → border 2px black80
//      · default   → border 1px black20, text black100
//      · hover: answered → blue40 · default → black10 (2px)
//  - Override kích thước theo mandate HOI-7: chip 38×28, radius 10
//    (doltech quick-review 40×40 radius 8 — chip dải part nhỏ hơn).
//  - Header part: `Part N · Đã làm x/y` (SemiBold 14/20 gray120) — port
//    dòng `Part N - Đã làm x/y` của Quick review doltech.
// Màu 100% từ @wakii/fe-shared/dol-theme colorsV2 — không hardcoded color.
// ─────────────────────────────────────────────────────────────────────────────
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useMemo } from 'react';

import { TOEIC_PARTS, questionRangeText, type ToeicPartDef } from './parts-model';

export interface ToeicPartGridProps {
  /** Parts hiển thị — default cả 7 (runner tự lọc theo skill view). */
  parts?: readonly ToeicPartDef[];
  /** Câu hiện tại (1-based) — chip được đánh dấu `current`. */
  currentNo?: number | null;
  /** Tập question number đã có đáp án — style `answered` (blue10). */
  answered?: ReadonlySet<number>;
  /** Chọn question number (jump). */
  onSelect?: (questionNo: number) => void;
}

const STYLE_ID = 'wkq-toeic-part-grid-styles';

/** Inject 1 lần — hover/selected cần CSS thật, inline style không cover. */
const GRID_CSS = `
.wkq-toeic-part + .wkq-toeic-part { margin-top: 16px; }
.wkq-toeic-part__header {
  display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px;
  font-size: 14px; line-height: 20px;
}
.wkq-toeic-part__name { font-weight: 600; color: ${colorsV2.gray120}; }
.wkq-toeic-part__done { font-weight: 400; color: ${colorsV2.gray120}; }
.wkq-toeic-part__chips { display: flex; flex-wrap: wrap; gap: 8px; }
.wkq-toeic-chip {
  box-sizing: border-box; width: 38px; height: 28px; border-radius: 10px;
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0; cursor: pointer;
  border: 1px solid ${colorsV2.black20};
  background-color: ${colorsV2.white100};
  color: ${colorsV2.black100};
  font-family: inherit; font-weight: 700; font-size: 14px; line-height: 1;
}
.wkq-toeic-chip:disabled { cursor: default; }
.wkq-toeic-chip[data-answered='true'] {
  background-color: ${colorsV2.blue10};
  border: 1px solid ${colorsV2.blue10};
  color: ${colorsV2.blue100};
}
.wkq-toeic-chip[data-answered='true']:not([data-current='true']):hover {
  border: 2px solid ${colorsV2.blue40};
}
.wkq-toeic-chip[data-answered='true'][data-current='true'] {
  border: 2px solid ${colorsV2.blue100};
}
.wkq-toeic-chip:not([data-answered='true'])[data-current='true'] {
  border: 2px solid ${colorsV2.black80};
}
.wkq-toeic-chip:not([data-answered='true']):not([data-current='true']):hover {
  border: 2px solid ${colorsV2.black10};
}
`;

export function ToeicPartGrid(props: ToeicPartGridProps) {
  const { parts = TOEIC_PARTS, currentNo = null, answered, onSelect } = props;

  const rows = useMemo(
    () =>
      parts.map((part) => {
        const nos = Array.from({ length: part.count }, (_, i) => part.startNo + i);
        const done = nos.filter((no) => answered?.has(no)).length;
        return { part, nos, done };
      }),
    [parts, answered],
  );

  return (
    <div>
      <style id={STYLE_ID}>{GRID_CSS}</style>
      {rows.map(({ part, nos, done }) => (
        <section key={part.id} className="wkq-toeic-part" data-part={part.id} data-skill={part.skill}>
          <header className="wkq-toeic-part__header">
            <span className="wkq-toeic-part__name">{part.name}</span>
            <span className="wkq-toeic-part__done">
              Đã làm {done}/{part.count} · Question {questionRangeText(part)}
            </span>
          </header>
          <div className="wkq-toeic-part__chips">
            {nos.map((no) => (
              <button
                key={no}
                type="button"
                className="wkq-toeic-chip"
                data-answered={answered?.has(no) === true}
                data-current={no === currentNo}
                aria-current={no === currentNo ? 'true' : undefined}
                aria-label={`Câu ${no}`}
                onClick={onSelect ? () => onSelect(no) : undefined}
                disabled={!onSelect}
              >
                {no}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
