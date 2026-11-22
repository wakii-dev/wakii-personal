// Tab 'Dashboard' (Entrance test) — port 1:1 doltech OverallSummarizeComponent
// (libs/domains/entrance-test/.../summarize/overall — /admin/khoa-hoc/entrance-test/
// overall): 'THỐNG KÊ' → BoxStatisticTrend (Tổng số bài chờ chấm / Tổng số bài mới nộp
// hôm qua / Tổng số bài đang chấm / Tổng số bài bị hệ thống gỡ) + BoxStatisticWith
// Description (Thời gian trả bài trung bình — trend % so kỳ trước, direction up=red /
// down=green vì giảm là tốt) + TableUserActivityLast3Days ×2 (TM/TA + EC có hoạt động
// trong 3 ngày gần đây — 2 cột chunk, ẩn khi rỗng). UserActivityRow + timeAgoFromNow +
// FinalTestStyles tái dùng QUA IMPORT từ sections/final-test/shared (không sửa file đó).
import { useMemo } from 'react';
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  ENTRANCE_EC_ACTIVITY,
  ENTRANCE_TM_TA_ACTIVITY,
  ENTRANCE_TEST_OVERALL,
  type EntranceActivityItem,
  type EntranceTestOverallStats,
} from '../../data/cs-ops-entrance-test.js';
import { secondsToHm } from '../assignment/utils.js';
import { FinalTestStyles, UserActivityRow, timeAgoFromNow } from '../final-test/shared.js';

/** getPercentChange — port verbatim doltech OverallSummarizeComponent. */
export function getPercentChange(first: number, last: number): number {
  if (first === 0 || last === 0) {
    return 0;
  }
  return Math.round(((last - first) / first) * 100);
}

/** BoxStatisticTrend — bigText (withAction doltech router.push — gap route wakii). */
function BoxStatisticTrend({ title, bigText }: { title: string; bigText: string }) {
  return (
    <div className="cso-box-trend">
      <span className="cso-box-title">{title}</span>
      <span className="cso-box-big">{bigText}</span>
    </div>
  );
}

/** BoxStatisticWithDescription — trend % + direction (up → red, down → green). */
function BoxStatisticWithDescription({
  title,
  bigText,
  trendText,
  subTitle,
  direction,
}: {
  title: string;
  bigText: string;
  trendText: string;
  subTitle: string;
  direction: 'up' | 'down';
}) {
  const isUp = direction === 'up';
  return (
    <div className="cso-box-trend">
      <span className="cso-box-title">{title}</span>
      <span className="cso-box-info">
        <span className="cso-box-big accent">{bigText}</span>
        <span className={`cso-box-percentage ${isUp ? 'up' : 'down'}`}>
          {trendText}
          <span aria-hidden className="cso-box-trend-icon">
            <Icon name={isUp ? 'arrow-up' : 'arrow-down'} size={14} />
          </span>
        </span>
      </span>
      <span className="cso-box-footer">{subTitle}</span>
    </div>
  );
}

/** TableUserActivityLast3Days — 2 cột chunk, ẩn khi rỗng (port return null). */
function ActivityBox({
  title,
  items,
  testId,
}: {
  title: string;
  items: EntranceActivityItem[];
  testId: string;
}) {
  if (items.length === 0) {
    return null;
  }
  const sorted = [...items].sort((a, b) => Date.parse(b.lastActive) - Date.parse(a.lastActive));
  const half = Math.ceil(sorted.length / 2);
  const left = sorted.slice(0, half);
  const right = sorted.slice(half);
  const renderItem = (item: EntranceActivityItem) => (
    <UserActivityRow
      key={item.userId}
      name={item.name}
      avatarUrl={item.picture}
      meta={<span className="cso-activity-meta">{timeAgoFromNow(item.lastActive)}</span>}
    />
  );
  return (
    <section className="cso-activity-box" aria-label={title} data-testid={testId}>
      <span className="cso-box-title">{title}</span>
      <div className="cso-activity-list">
        <div className="cso-activity-column">{left.map(renderItem)}</div>
        <span aria-hidden className="cso-activity-sep" />
        <div className="cso-activity-column">{right.map(renderItem)}</div>
      </div>
    </section>
  );
}

export interface EntranceTestDashboardTabProps {
  /** Override cho test/standalone — mặc định mock ENTRANCE_TEST_OVERALL. */
  stats?: EntranceTestOverallStats;
}

export function EntranceTestDashboardTab({
  stats = ENTRANCE_TEST_OVERALL,
}: EntranceTestDashboardTabProps) {
  const percentage = useMemo(
    () => getPercentChange(stats.averageTimeFinishTestBefore, stats.averageTimeFinishTest),
    [stats],
  );
  const trendText = percentage === 0 ? '0%' : `${percentage > 0 ? '+' : '-'}${Math.abs(percentage)}%`;

  return (
    <div className="cso-entrance" data-testid="cs-ops-tab-entrance-dashboard">
      <style>{ENTRANCE_DASHBOARD_CSS}</style>
      <FinalTestStyles />
      <span className="cso-section-title">THỐNG KÊ</span>
      <div className="cso-columns-2">
        <BoxStatisticTrend title="Tổng số bài chờ chấm" bigText={String(stats.totalWaitingForMark)} />
        <BoxStatisticTrend
          title="Tổng số bài mới nộp hôm qua"
          bigText={String(stats.totalSubmittedYesterday)}
        />
      </div>
      <div className="cso-columns-2">
        <BoxStatisticTrend title="Tổng số bài đang chấm" bigText={String(stats.totalInMarkingTest)} />
        <BoxStatisticTrend title="Tổng số bài bị hệ thống gỡ" bigText={String(stats.totalTakenBySystem)} />
      </div>
      <div className="cso-columns-1">
        <BoxStatisticWithDescription
          title="Thời gian trả bài trung bình"
          bigText={secondsToHm(stats.averageTimeFinishTest)}
          trendText={trendText}
          subTitle="Last 7 days"
          direction={percentage >= 0 ? 'up' : 'down'}
        />
      </div>
      <ActivityBox
        title="TM/TA có hoạt động trong 3 ngày gần đây"
        items={ENTRANCE_TM_TA_ACTIVITY}
        testId="cs-ops-entrance-tmta-activity"
      />
      <ActivityBox
        title="EC có hoạt động trong 3 ngày gần đây"
        items={ENTRANCE_EC_ACTIVITY}
        testId="cs-ops-entrance-ec-activity"
      />
    </div>
  );
}

export const ENTRANCE_DASHBOARD_CSS = `
.cso-entrance { display: grid; gap: 24px; grid-auto-rows: max-content; }
.cso-columns-1 { display: grid; grid-template-columns: 1fr; gap: 24px; }
.cso-columns-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
.cso-box-trend { background: ${colorsV2.white100}; padding: 18px 20px; border-radius: 12px; display: grid; gap: 6px; }
.cso-box-title { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.cso-box-big { font-size: 24px; line-height: 32px; font-weight: 600; color: ${colorsV2.gray180}; }
.cso-box-big.accent { color: ${colorsV2.red100}; }
.cso-box-info { display: flex; align-items: baseline; gap: 8px; }
.cso-box-percentage { font-size: 14px; line-height: 20px; font-weight: 500; display: inline-flex; align-items: center; gap: 4px; }
.cso-box-percentage.up { color: ${colorsV2.red100}; }
.cso-box-percentage.down { color: ${colorsV2.green100}; }
.cso-box-trend-icon { line-height: 0; display: inline-flex; }
.cso-box-footer { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; font-style: italic; }
.cso-activity-box { background: ${colorsV2.white100}; border-radius: 12px; padding: 18px 20px; display: grid; gap: 16px; }
.cso-activity-list { display: grid; grid-template-columns: 1fr max-content 1fr; gap: 28px; }
.cso-activity-column { display: grid; gap: 18px; align-content: start; }
.cso-activity-sep { width: 1px; align-self: stretch; background: ${colorsV2.gray20}; }
.cso-activity-meta { font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; }
`;
