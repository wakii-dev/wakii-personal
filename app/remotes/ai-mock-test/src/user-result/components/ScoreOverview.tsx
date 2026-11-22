// ScoreOverview — port doltech SectionAiMockTestScores + BandBadge + per-criteria
// hover breakdown (visual language StudentVirtualExamMarkedSingleMode): card trắng
// viền primary100, overall band bold 32/40 màu primary100 + progress bar
// primary100/primary20 + label "OVERALL"; lưới criteria: band bold 20/28 gray160,
// bar gray120/gray20, label gray160 — mỗi criterion bọc Tooltip hover breakdown
// (band + % + điểm thô provider khi có).
import { Tooltip } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { formatBand } from '../../do-test/model';
import type { MarkedResult } from '../marked-result';
import { BandBadge } from './BandBadge';

const css = `
.wkq-amt-scores {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.primary100};
  border-radius: 8px;
  padding: 20px;
}
.wkq-amt-scores__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 24px;
  justify-items: center;
}
@media (min-width: 775px) {
  .wkq-amt-scores__layout {
    grid-auto-flow: column;
    grid-template-columns: none;
    column-gap: 40px;
    align-items: center;
  }
  .wkq-amt-scores__overall {
    position: relative;
    border-right: 1px solid ${colorsV2.gray20};
    padding-right: 40px;
  }
}
.wkq-amt-scores__overall {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}
.wkq-amt-scores__overall-number {
  font-weight: 700;
  font-size: 32px;
  line-height: 40px;
  color: ${colorsV2.primary100};
  margin: 0;
}
.wkq-amt-scores__overall-bar {
  width: 66px;
  height: 8px;
  border-radius: 4px;
  background-color: ${colorsV2.primary20};
  overflow: hidden;
}
.wkq-amt-scores__overall-bar-fill {
  height: 100%;
  background-color: ${colorsV2.primary100};
}
.wkq-amt-scores__overall-label {
  font-weight: 600;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray120};
  text-transform: uppercase;
  margin: 0;
}
.wkq-amt-scores__criteria {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 20px;
}
@media (min-width: 775px) {
  .wkq-amt-scores__criteria {
    grid-auto-flow: column;
    grid-template-columns: none;
    gap: 20px;
  }
}
.wkq-amt-criterion {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}
.wkq-amt-criterion__band {
  font-weight: 700;
  font-size: 20px;
  line-height: 28px;
  color: ${colorsV2.gray160};
  margin: 0;
}
.wkq-amt-criterion__bar {
  width: 66px;
  height: 5px;
  border-radius: 3px;
  background-color: ${colorsV2.gray20};
  overflow: hidden;
}
.wkq-amt-criterion__bar-fill {
  height: 100%;
  background-color: ${colorsV2.gray120};
}
.wkq-amt-criterion__label {
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray160};
  margin: 0;
}
.wkq-amt-criterion__breakdown {
  display: grid;
  gap: 4px;
  font-size: 13px;
  line-height: 18px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-criterion__breakdown strong { color: ${colorsV2.neutral180}; }
`;

/** Tooltip breakdown một tiêu chí — band /9, % chấm, điểm thô provider (nếu biết). */
function criterionBreakdown(c: MarkedResult['criteria'][number]) {
  const percent = Math.round((c.band / 9) * 100);
  return (
    <div className="wkq-amt-criterion__breakdown">
      <span>
        <strong>({c.name}) {c.label}</strong>
      </span>
      <span>Band {formatBand(c.band)}/9 · {percent}%</span>
      {c.rawPercent !== undefined && <span>Điểm thô provider: {c.rawPercent}/100</span>}
    </div>
  );
}

export function ScoreOverview({ marked }: { marked: MarkedResult }) {
  const overallPercent = Math.min(100, (marked.overallBand / 9) * 100);
  return (
    <>
      <style>{css}</style>
      <section className="wkq-amt-scores" aria-label="Điểm số">
        <div className="wkq-amt-scores__layout">
          <div className="wkq-amt-scores__overall">
            <p className="wkq-amt-scores__overall-number">{formatBand(marked.overallBand)}</p>
            <div
              className="wkq-amt-scores__overall-bar"
              role="progressbar"
              aria-label="Band overall"
              aria-valuenow={marked.overallBand}
              aria-valuemin={0}
              aria-valuemax={9}
            >
              <div
                className="wkq-amt-scores__overall-bar-fill"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
            <p className="wkq-amt-scores__overall-label">Overall</p>
            <BandBadge band={marked.overallBand} />
          </div>
          <div className="wkq-amt-scores__criteria">
            {marked.criteria.map((c) => (
              <Tooltip key={c.name} title={criterionBreakdown(c)}>
                <div
                  className="wkq-amt-criterion"
                  tabIndex={0}
                  aria-label={`(${c.name}) ${c.label} — band ${formatBand(c.band)} trên 9`}
                >
                  <p className="wkq-amt-criterion__band">{formatBand(c.band)}</p>
                  <div className="wkq-amt-criterion__bar">
                    <div
                      className="wkq-amt-criterion__bar-fill"
                      style={{ width: `${(c.band / 9) * 100}%` }}
                    />
                  </div>
                  <p className="wkq-amt-criterion__label">{c.label}</p>
                </div>
              </Tooltip>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
