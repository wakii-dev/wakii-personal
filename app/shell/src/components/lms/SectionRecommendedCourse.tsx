// SectionRecommendedCourse — widget "Khóa học gợi ý cho bạn" (port
// SectionRecommendedCourse + DolCourseSuggestCard4 + getSuggestCourse doltech):
// card ngang ảnh gradient IELTS/SAT + bậc thang gợi ý khóa kế tiếp theo level
// đang học (logic getSuggestCourse port 1:1 từ doltech).
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import { IconBookCourse } from './lms-icons';
import { dolTextStyle, dotDivider, SECTION_TITLE_STYLE, verticalSpace } from './lms-tokens';

export interface RecommendedCourse {
  type: 'IELTS' | 'SAT';
  curentLevel: string;
  suggestLevel: string;
  totalLesson: number;
  totalClass: number;
  courseLink?: string;
  description?: string;
  customeName?: string;
}

/** Ảnh khóa học gradient (ImgLibCourseImage parity) — IELTS đỏ hồng, SAT xanh.
 * Gradient là ASSET ảnh của doltech (không phải màu palette colorsV2) — giữ
 * nguyên giá trị spec thay vì tự chế từ token. */
function CourseImage({ type, level }: { type: 'IELTS' | 'SAT'; level: string }) {
  return (
    <div
      className="flex shrink-0 flex-col items-center justify-center"
      style={{
        width: 84,
        height: 84,
        borderRadius: 12,
        background:
          type === 'SAT'
            ? 'linear-gradient(135deg, #4469ec 0%, #79baf7 100%)'
            : 'linear-gradient(135deg, #dc1717 0%, #f66f8f 100%)',
      }}
      aria-hidden="true"
    >
      <img
        src="https://dol-english-resource-dev.s3.ap-southeast-1.amazonaws.com/PUBLIC/MEDIA/IELTS_496b5815d6.svg"
        alt=""
        width={34}
        height={22}
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
      <span style={{ ...dolTextStyle('bold/32-40', 'white100') }}>{level}</span>
    </div>
  );
}

/** Bậc thang gợi ý — getSuggestCourse doltech port nguyên bảng IELTS ladder
 * (level values = CourseLevelEnum doltech: 'PRE', '4.0', '5.0', … 'INT2'). */
export function getSuggestedCourse(level?: string): RecommendedCourse | null {
  switch (level) {
    case 'PRE':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '4.0', totalClass: 27, totalLesson: 202, courseLink: 'https://www.dolenglish.vn/ielts/ielts-4', description: 'Học Tư Duy - Xây lại nền tảng như ý' };
    case '4.0':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '5.0', totalClass: 27, totalLesson: 188, courseLink: 'https://www.dolenglish.vn/ielts/ielts-5', description: 'Mở rộng kiến thức cơ bản - Chuẩn bị nền tảng tư duy' };
    case '5.0':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '6.0', totalClass: 27, totalLesson: 187, courseLink: 'https://www.dolenglish.vn/ielts/ielts-6', description: 'Tích lũy thêm ít nhất - đạt kết quả cao nhất' };
    case '6.0':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '6.5', totalClass: 27, totalLesson: 172, courseLink: 'https://www.dolenglish.vn/ielts/ielts-65', description: 'Học tư duy - Chiến thuật hợp lý' };
    case '6.5':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '7.0', totalClass: 27, totalLesson: 196, courseLink: 'https://www.dolenglish.vn/ielts/ielts-7', description: 'Học Tư Duy - Rõ Tiêu Chí' };
    case '7.0':
    case 'INT2':
      return { type: 'IELTS', curentLevel: level, suggestLevel: '8.0', customeName: 'W/S 8.0', totalClass: 16, totalLesson: 101, courseLink: 'https://www.dolenglish.vn/ielts/writing-speaking', description: 'Học Tư Duy - Rõ Tiêu Chí' };
    case 'INT0':
      return { type: 'IELTS', curentLevel: level, suggestLevel: 'INT1', totalClass: 40, totalLesson: 328, courseLink: 'https://www.dolenglish.vn/ielts/ielts-intensive-1', description: 'Học Tư Duy - Chiến thuật hợp lý' };
    case 'INT1':
      return { type: 'IELTS', curentLevel: level, suggestLevel: 'INT2', totalClass: 40, totalLesson: 294, courseLink: 'https://www.dolenglish.vn/ielts/ielts-intensive-2', description: 'Học Tư Duy - Rõ tiêu chí' };
    default:
      return null;
  }
}

export interface SectionRecommendedCourseProps {
  recommendedCourse?: RecommendedCourse | null;
}

export function SectionRecommendedCourse({ recommendedCourse }: SectionRecommendedCourseProps) {
  if (!recommendedCourse) return null;
  const {
    type = 'IELTS',
    curentLevel,
    suggestLevel,
    totalClass,
    totalLesson,
    courseLink,
    description,
    customeName,
  } = recommendedCourse;

  return (
    <section
      className="section-recommended-course"
      style={{ ...verticalSpace(20) }}
      aria-label="Khóa học gợi ý cho bạn"
    >
      <p style={SECTION_TITLE_STYLE}>Khóa học gợi ý cho bạn</p>
      <div
        className="recommended-course-card grid cursor-pointer gap-5 rounded-2 min-[481px]:grid-cols-[max-content_minmax(0,1fr)]"
        style={{
          padding: 20,
          backgroundColor: colorsV2.white100,
          boxShadow: shadows.neutralBlueToBot1,
          transition: 'box-shadow 200ms ease',
        }}
        onClick={() => window.open(courseLink, '_blank')}
        onKeyDown={(e) => {
          if (e.key === 'Enter') window.open(courseLink, '_blank');
        }}
        role="link"
        tabIndex={0}
        aria-label={`Xem khóa ${type} ${customeName || suggestLevel}`}
      >
        <CourseImage type={type} level={suggestLevel} />
        <div>
          <p style={{ ...dolTextStyle('medium/14-20', 'blue100'), marginBottom: 4 }}>
            Tiếp theo khóa {type} {curentLevel}
          </p>
          <p style={{ ...dolTextStyle('regular/14-20', 'gray160'), marginBottom: 4 }}>{description}</p>
          <p style={{ ...dolTextStyle('semi-bold/20-28', 'black100'), marginBottom: 12 }}>
            {type} {customeName || suggestLevel}
          </p>
          <div className="flex items-center" style={{ gap: 8 }}>
            <span style={{ color: colorsV2.gray120, display: 'flex' }}>
              <IconBookCourse size={20} />
            </span>
            <span className="flex items-center" style={{ gap: 6 }}>
              <span style={dolTextStyle('regular/14-20', 'gray160')}>{totalClass} Buổi</span>
              <span style={dotDivider()} />
              <span style={dolTextStyle('regular/14-20', 'gray160')}>{totalLesson} Bài học</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
