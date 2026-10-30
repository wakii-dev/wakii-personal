// Catalog đề mẫu — FE-side cho S1: exams-svc (master plan S3a) chưa tồn tại nên
// KHÔNG có endpoint "list đề"; data tĩnh ở đây là placeholder có chủ đích (giữ đúng
// nhịp: đợi exams-svc thì đổi thành useQuery — UI không đổi).
// Mọi đề đều kind='speaking' — luồng này chấm qua ai-grading-svc POST grading/jobs.
export interface MockExam {
  id: string;
  title: string;
  level: 'A2' | 'B1' | 'B2' | 'C1';
  /** Thời lượng tối đa phần nói — giây. Đủ giờ → recorder tự dừng (auto-stop). */
  durationSec: number;
  description: string;
  /** Đề bài gửi thẳng cho provider chấm (trường prompt bắt buộc của grading job). */
  prompt: string;
}

export const MOCK_EXAMS: MockExam[] = [
  {
    id: 'speaking-a2-intro',
    title: 'Giới thiệu bản thân',
    level: 'A2',
    durationSec: 60,
    description: 'Nói về tên, công việc và sở thích của bạn.',
    prompt: 'Introduce yourself: your name, your job or studies, and two of your hobbies. Speak for about one minute.',
  },
  {
    id: 'speaking-b1-routine',
    title: 'Ngày thường của bạn',
    level: 'B1',
    durationSec: 90,
    description: 'Mô tả một ngày bình thường từ sáng đến tối.',
    prompt: 'Describe your typical weekday from morning to evening. Mention times, places and one thing you would like to change about your routine.',
  },
  {
    id: 'speaking-b2-wfh',
    title: 'Ý kiến: Làm việc từ xa',
    level: 'B2',
    durationSec: 120,
    description: 'Trình bày quan điểm kèm 2 lý lẽ và 1 ví dụ.',
    prompt: 'Some companies let employees work from home permanently. Do you think this is a good idea? Give two reasons and one example from your own experience.',
  },
  {
    id: 'speaking-c1-ai-education',
    title: 'Thảo luận: AI trong giáo dục',
    level: 'C1',
    durationSec: 180,
    description: 'Phân tích lợi — hại và đưa ra kết luận rõ ràng.',
    prompt: 'AI tools are increasingly used by students. Analyse the advantages and drawbacks of this trend and finish with a clear conclusion about how schools should respond.',
  },
];
