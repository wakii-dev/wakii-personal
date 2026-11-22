// SectionRemind — widget "Nhắc nhở điền form" (port SectionRemind + RemindCard
// doltech): remind entrance form chưa nộp + remind feedback khóa vừa kết thúc.
// Card: trắng radius 20 padding 20, icon box 48 vàng (yellow10/yellow100), text
// HTML như doltech (dangerouslySetInnerHTML — nội dung nội bộ LMS, không user
// input), action TextLink xanh mở link tab mới.
import type { ReactNode } from 'react';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { LmsUnsubmittedFeedbackCourse } from '../../api/lms';
import { IconArrowRight, IconEntranceForm, IconFeedbackCheck } from './lms-icons';
import { dolCard, dolTextStyle, flexGap, SECTION_TITLE_STYLE, verticalSpace } from './lms-tokens';

/** Link survey entrance form doltech (SectionRemind hardcode doltech). */
const ENTRANCE_FORM_LINK = 'https://share.hsforms.com/1ok_MTAQrRAe--a_FhTYXQw4a81j';

interface RemindCardProps {
  icon?: ReactNode;
  text?: string;
  subText?: string;
  actionText?: string;
  link?: string;
}

/** RemindCard parity — flex icon trái + nội dung phải, action link bên phải. */
function RemindCard({ icon, text, subText, actionText, link }: RemindCardProps) {
  return (
    <div
      className="remind-card flex w-full"
      style={{ ...dolCard(20), borderRadius: 20, ...flexGap(20) }}
    >
      <div
        className="flex items-center justify-center"
        style={{ minWidth: 48, height: 48, backgroundColor: colorsV2.yellow10, borderRadius: 12 }}
      >
        <span style={{ color: colorsV2.yellow100, display: 'flex', fontSize: 20 }}>{icon}</span>
      </div>
      <div
        className="grid w-full items-start"
        style={{ gap: 4, gridTemplateColumns: 'minmax(0, 1fr) max-content' }}
      >
        <div style={{ ...verticalSpace(4) }}>
          <p style={{ ...dolTextStyle('regular/14-20', 'gray180') }}>
            <span dangerouslySetInnerHTML={{ __html: text ?? '' }} />
          </p>
          {subText && (
            <p style={{ ...dolTextStyle('regular/14-20', 'gray180') }}>
              <span dangerouslySetInnerHTML={{ __html: subText }} />
            </p>
          )}
        </div>
        <button
          type="button"
          className="flex cursor-pointer items-center border-none bg-transparent p-0"
          style={{ ...flexGap(4), color: colorsV2.blue100 }}
          onClick={() => window.open(link, '_blank')}
        >
          <span style={dolTextStyle('medium/14-20', 'blue100')}>{actionText}</span>
          <IconArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

export interface SectionRemindProps {
  submittedEntranceForm?: boolean;
  unSubmittedFeedbackCourse?: LmsUnsubmittedFeedbackCourse | null;
  /** Link feedback build từ khóa + học viên (getFeedbackLink doltech — LMS svc tương lai). */
  feedbackLink?: string | null;
}

export function SectionRemind({
  submittedEntranceForm,
  unSubmittedFeedbackCourse,
  feedbackLink,
}: SectionRemindProps) {
  const { skillNames, program, level } = unSubmittedFeedbackCourse ?? {};
  return (
    <section className="section-remind" style={{ ...verticalSpace(20) }} aria-label="Nhắc nhở điền form">
      <p style={SECTION_TITLE_STYLE}>Nhắc nhở điền form</p>
      <div style={{ ...verticalSpace(16) }}>
        {!submittedEntranceForm && (
          <RemindCard
            icon={<IconEntranceForm />}
            text="Bạn cần cung cấp đầy đủ thông tin để thành học viên chính thức và nhận được sách"
            subText="<b>Lưu ý</b>: Dữ liệu sẽ được cập nhật sau 1-2 tiếng từ lúc bạn nộp form"
            actionText="Điền form"
            link={ENTRANCE_FORM_LINK}
          />
        )}
        {feedbackLink && unSubmittedFeedbackCourse && (
          <RemindCard
            icon={<IconFeedbackCheck />}
            text={`Chúc mừng bạn đã hoàn thành lớp <b>${program ?? ''} ${level ?? ''}</b>, kỹ năng <b>${skillNames?.toString() ?? ''}</b>, DOL rất mong có thể nhận được những ý kiến đóng góp quý giá của bạn sau khóa học nè.`}
            actionText="Điền Feedback"
            link={feedbackLink}
          />
        )}
      </div>
    </section>
  );
}
