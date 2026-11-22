// Overview — port 1:1 doltech TATMFinalTestOverview (libs/modules/.../final-test/
// all/overview/TaTMFinalTestOverview.tsx): 3 nhóm stats
//   'THỐNG KÊ SKILL CHẤM TRỄ'  → 3 BoxStatisticTrend (Trễ hơn 2/4/7 ngày)
//   'TỐC ĐỘ 7 NGÀY GẦN ĐÂY'    → 3 BoxStatisticTrend (avg + percentage so 7 ngày trước)
//   'TÌNH HÌNH HIỆN TẠI'       → 2 BoxStatisticMultiMetric (normal / rolling course)
//   + TableTeacherActivityLast3Days + TableTaTmActivityLast3Days (2 cột chia đều,
//  ẩn khi rỗng — port giữ). Trend màu: green khi % >= 0, red khi < 0 (icon mũi
// tên doltech ArrowDown/ArrowUp → ui-kit arrow-down/arrow-up).
import { Fragment } from 'react';
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  FINAL_TEST_OVERVIEW,
  FINAL_TEST_TATM_ACTIVITY,
  FINAL_TEST_TEACHER_ACTIVITY,
  type FinalTestActivityItem,
  type FinalTestOverviewStats,
} from '../../data/final-test-overview.js';
import { getChangePercentage, secondsToHm } from '../../data/final-test-shared.js';
import { FinalTestStyles, UserActivityRow, timeAgoFromNow } from './shared.js';

const overviewCss = `
.ft-overview { display: grid; gap: 24px; grid-auto-rows: max-content; }
.ft-overview-section-title { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.gray120}; }
.ft-overview-columns-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.ft-overview-columns-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
.ft-box-trend { background: ${colorsV2.white100}; padding: 18px 20px; border-radius: 12px; display: grid; gap: 6px; }
.ft-box-trend-title { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-box-trend-info { display: flex; align-items: baseline; gap: 8px; }
.ft-box-trend-big { font-size: 24px; line-height: 32px; font-weight: 600; color: ${colorsV2.gray180}; }
.ft-box-trend-percentage { font-size: 14px; line-height: 20px; font-weight: 500; }
.ft-box-trend-percentage.up { color: ${colorsV2.green100}; }
.ft-box-trend-percentage.down { color: ${colorsV2.red100}; }
.ft-box-trend-footer { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; font-style: italic; }
.ft-box-multi { background: ${colorsV2.white100}; border-radius: 12px; padding: 18px 20px 20px; display: grid; gap: 8px; }
.ft-box-multi-title { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-box-multi-metrics { display: grid; align-items: center; gap: 24px; }
.ft-box-multi-metrics.have-3 { grid-template-columns: 1fr max-content 1fr max-content 1fr; }
.ft-box-multi-figure { text-align: left; }
.ft-box-multi-value { font-size: 20px; line-height: 28px; font-weight: 600; color: ${colorsV2.gray180}; }
.ft-box-multi-desc { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-separator-vertical { width: 1px; align-self: stretch; background: ${colorsV2.gray20}; }
.ft-activity-box { background: ${colorsV2.white100}; border-radius: 12px; padding: 18px 20px; display: grid; gap: 16px; }
.ft-activity-title { font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-activity-list { display: grid; grid-template-columns: 1fr max-content 1fr; gap: 28px; }
.ft-activity-column { display: grid; gap: 18px; align-content: start; }
.ft-trend-icon { line-height: 0; display: inline-flex; }
`;

/** BoxStatisticTrend — bigText + percentage so sánh (0% → không hiện trend). */
function BoxStatisticTrend({
  title,
  bigText,
  subTitle,
  percentage,
}: {
  title: string;
  bigText: string;
  subTitle?: string;
  percentage?: number;
}) {
  const trendText =
    percentage === 0 ? '0%' : `${(percentage ?? 0) > 0 ? '+' : '-'}${Math.abs(percentage ?? 0)}%`;
  const isUp = (percentage ?? 0) >= 0;
  return (
    <div className="ft-box-trend">
      <span className="ft-box-trend-title">{title}</span>
      <div className="ft-box-trend-info">
        <span className="ft-box-trend-big">{bigText}</span>
        {percentage !== undefined && percentage !== 0 && (
          <span className={`ft-box-trend-percentage ${isUp ? 'up' : 'down'}`}>
            {trendText}
            <span aria-hidden className="ft-trend-icon">
              <Icon name={isUp ? 'arrow-down' : 'arrow-up'} size={14} />
            </span>
          </span>
        )}
      </div>
      {subTitle && <span className="ft-box-trend-footer">{subTitle}</span>}
    </div>
  );
}

/** BoxStatisticMultiMetric — title + N figure (value + description), ngăn cách
 * bằng separator dọc (port Separators gray20). */
function BoxStatisticMultiMetric({
  title,
  criterias,
}: {
  title: string;
  criterias: { value: number; description: string }[];
}) {
  return (
    <div className="ft-box-multi">
      <span className="ft-box-multi-title">{title}</span>
      <div className={`ft-box-multi-metrics have-${criterias.length}`}>
        {criterias.map((criteria, index) => (
          <Fragment key={criteria.description}>
            {index > 0 && <span aria-hidden className="ft-separator-vertical" />}
            <div className="ft-box-multi-figure">
              <div className="ft-box-multi-value">{criteria.value}</div>
              <div className="ft-box-multi-desc">{criteria.description}</div>
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** ActivityLast3Days — 2 cột chunk data, ẩn khi rỗng (port return null). */
function ActivityBox({
  title,
  items,
  boxLabel,
}: {
  title: string;
  items: FinalTestActivityItem[];
  boxLabel: string;
}) {
  if (items.length === 0) {
    return null;
  }
  const half = Math.ceil(items.length / 2);
  const left = items.slice(0, half);
  const right = items.slice(half);
  const renderItem = (item: FinalTestActivityItem) => (
    <UserActivityRow
      key={item.userId}
      name={item.name}
      meta={<span className="ft-cell-meta">{timeAgoFromNow(item.lastActiveAt)}</span>}
    />
  );
  return (
    <section className="ft-activity-box" aria-label={boxLabel}>
      <span className="ft-activity-title">{title}</span>
      <div className="ft-activity-list">
        <div className="ft-activity-column">{left.map(renderItem)}</div>
        <span aria-hidden className="ft-separator-vertical" />
        <div className="ft-activity-column">{right.map(renderItem)}</div>
      </div>
    </section>
  );
}

interface OverviewProps {
  /** Override cho test/standalone — mặc định mock FINAL_TEST_OVERVIEW. */
  stats?: FinalTestOverviewStats;
}

export function Overview({ stats = FINAL_TEST_OVERVIEW }: OverviewProps) {
  return (
    <div className="ft-overview" data-testid="ft-overview">
      <style>{overviewCss}</style>
      <FinalTestStyles />
      <span className="ft-overview-section-title">THỐNG KÊ SKILL CHẤM TRỄ</span>
      <div className="ft-overview-columns-3">
        <BoxStatisticTrend title="Trễ hơn 2 ngày" bigText={String(stats.lateMoreThan3Days)} />
        <BoxStatisticTrend title="Trễ hơn 4 ngày" bigText={String(stats.lateMoreThan4Days)} />
        <BoxStatisticTrend title="Trễ hơn 7 ngày" bigText={String(stats.lateMoreThan7Days)} />
      </div>

      <span className="ft-overview-section-title">TỐC ĐỘ 7 NGÀY GẦN ĐÂY</span>
      <div className="ft-overview-columns-3">
        <BoxStatisticTrend
          title="Thời gian nhận chấm trung bình"
          bigText={secondsToHm(stats.avgTimeToStartMarkingInSeconds)}
          subTitle="Last 7 days"
          percentage={getChangePercentage(
            stats.last7DayAvgTimeToStartMarkingInSeconds,
            stats.avgTimeToStartMarkingInSeconds,
          )}
        />
        <BoxStatisticTrend
          title="Thời gian chấm trung bình"
          bigText={secondsToHm(stats.avgTimeToMarkedInSeconds)}
          subTitle="Last 7 days"
          percentage={getChangePercentage(
            stats.last7DayAvgTimeToMarkedInSeconds,
            stats.avgTimeToMarkedInSeconds,
          )}
        />
        <BoxStatisticTrend
          title="Thời gian tổng trung bình"
          bigText={secondsToHm(stats.avgTotalTimeToMarkInSeconds)}
          subTitle="Last 7 days"
          percentage={getChangePercentage(
            stats.last7DayAvgTotalTimeToMarkInSeconds,
            stats.avgTotalTimeToMarkInSeconds,
          )}
        />
      </div>

      <span className="ft-overview-section-title">TÌNH HÌNH HIỆN TẠI</span>
      <div className="ft-overview-columns-2">
        <BoxStatisticMultiMetric
          title="Tình hình chấm bài normal course"
          criterias={[
            { value: stats.normalCourse.submittedCount, description: 'Bài chờ chấm' },
            { value: stats.normalCourse.inMarkingCount, description: 'Bài đang chấm' },
            { value: stats.normalCourse.markedCount, description: 'Bài chấm xong' },
          ]}
        />
        <BoxStatisticMultiMetric
          title="Tình hình chấm bài rolling course"
          criterias={[
            { value: stats.rollingCourse.submittedCount, description: 'Số skills chờ chấm' },
            { value: stats.rollingCourse.inMarkingCount, description: 'Số skills đang chấm' },
            { value: stats.rollingCourse.markedCount, description: 'Số skills chấm xong' },
          ]}
        />
      </div>

      <ActivityBox
        boxLabel="GV có hoạt động trong 3 ngày gần đây"
        title="GV có hoạt động trong 3 ngày gần đây"
        items={FINAL_TEST_TEACHER_ACTIVITY}
      />
      <ActivityBox
        boxLabel="TA/TM có hoạt động trong 3 ngày gần đây"
        title="TA/TM có hoạt động trong 3 ngày gần đây"
        items={FINAL_TEST_TATM_ACTIVITY}
      />
    </div>
  );
}
