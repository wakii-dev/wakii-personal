// PreparationPage — màn INTRO_QUESTION / *_PREPARATION (WEAVER port doltech
// IntroQuestionPage + IntroSkill/* + Preparation/ListeningPreparation &
// SpeakingPreparation). 2 phase:
//  - 'guide' (INTRO_QUESTION): title + HorizontalInfo + separator + 2 block
//    "Hướng dẫn làm bài" / "Thông tin bài test" (bullet list) + nút Bắt đầu;
//    nội dung checklist per skill giữ nguyên copy doltech.
//  - 'device' (LISTENING/SPEAKING_PREPARATION): kiểm tra thiết bị nghe (nút
//    phát âm thanh mẫu) / kiểm tra microphone (doltech có IntroSpeechRecorder
//    — wakii chưa port MediaRecorder nên chỉ giữ hướng dẫn, xem deviation).
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useRef, useState } from 'react';
import {
  ActionButtonRow,
  ExamFlowStatePageLayout,
  FixedWidthContent,
  HorizontalInfo,
  InfoIcon,
  SkillIcon,
} from './ExamFlowLayout';
import type { PartSummary } from './useExamFlow';

/** Âm thanh mẫu kiểm tra loa — giữ nguyên URL doltech ListeningPreparation. */
export const DEVICE_CHECK_AUDIO_URL =
  'https://suijm9clouobj.vcdn.cloud/TEXT_TO_SPEECH_GG/audio/c4a1c842546a5d20b3c48fb6196d86ed.mp3';

export interface PreparationPageProps {
  part?: PartSummary;
  /** guide = checklist trước bài (INTRO_QUESTION); device = kiểm tra thiết bị. */
  phase?: 'guide' | 'device';
  onStart?: () => void;
  loading?: boolean;
}

/** Bullet list block — port UserGuideInfo (title semi-bold/20-28, li regular/14-20). */
function UserGuideInfo({ title, content }: { title: string; content: string[] }) {
  return (
    <div>
      <p style={{ margin: '0 0 10px', fontSize: 20, lineHeight: '28px', fontWeight: 600, color: colorsV2.black100 }}>
        {title}
      </p>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {content.map((item, idx) => (
          <li
            key={idx}
            style={{
              marginBottom: 8,
              paddingLeft: 12,
              position: 'relative',
              fontSize: 14,
              lineHeight: '20px',
              color: colorsV2.black100,
            }}
          >
            <span aria-hidden="true" style={{ position: 'absolute', left: 0 }}>
              •
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** HorizontalInfo của part theo skill — port các IntroSkill/*QuestionIntro. */
function partInfoItems(part: PartSummary) {
  const minutes = `${Math.ceil(part.durationSec / 60)} phút`;
  switch (part.skill) {
    case 'reading':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} câu hỏi` },
        { icon: <InfoIcon name="file" />, text: `${part.sectionCount} đoạn văn` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'listening':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} câu hỏi` },
        { icon: <InfoIcon name="file" />, text: `${part.sectionCount} bài nghe` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'writing':
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} bài viết` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
    case 'speaking':
    default:
      return [
        { icon: <InfoIcon name="help-circle" />, text: `${part.questionCount} bài nói` },
        { icon: <InfoIcon name="clock" />, text: minutes },
      ];
  }
}

/** Checklist "Hướng dẫn làm bài" — port copy từng IntroSkill. */
function guideInstructions(part: PartSummary): string[] {
  switch (part.skill) {
    case 'writing':
      return ['Viết dựa trên đề bài yêu cầu', 'Viết trực tiếp trên trang web'];
    case 'speaking':
      return [
        'Sử dụng chức năng ghi âm để nói',
        'Bạn có thể ghi âm bằng thiết bị của mình rồi đăng tệp ghi âm',
        'Bạn có thể thay đổi tệp ghi âm trong thời gian làm bài',
      ];
    case 'reading':
    case 'listening':
    default:
      return ['Trả lời tất cả câu hỏi', 'Bạn có thể thay đổi câu trả lời trong quá trình làm bài'];
  }
}

/** Checklist "Thông tin bài test" — port copy từng IntroSkill (count nội suy). */
function testInfo(part: PartSummary): string[] {
  const minutes = `${Math.ceil(part.durationSec / 60)} phút`;
  switch (part.skill) {
    case 'listening':
      return [
        `Có tất cả ${part.questionCount} câu hỏi, được chia thành ${part.sectionCount} phần trong bài test này`,
        'Mỗi câu hỏi chỉ có một đáp án đúng',
        'Bạn sẽ đi qua từng phần của bài test',
        'Bạn chỉ được nghe một lần, và không được pause, replay bài nghe',
      ];
    case 'writing':
      return [
        `Có tất cả ${part.questionCount} bài viết bạn phải hoàn thành`,
        'Viết trong số lượng từ nhất định',
        'Bạn chỉ được phép làm bài trong thời gian quy định',
      ];
    case 'speaking':
      return [
        `Có tất cả ${part.questionCount} bài nói`,
        `Bạn phải hoàn thành trong vòng ${minutes}`,
        'Bạn sẽ không được tạm dừng bài nói trong quá trình ghi âm',
        'Khi đã hoàn thành ghi âm bạn mới có thể nộp bài',
      ];
    case 'reading':
    default:
      return [
        `Có tất cả ${part.questionCount} câu hỏi và ${part.sectionCount} đoạn văn trong bài test này`,
        'Mỗi câu hỏi có thể có một hoặc nhiều đáp án đúng',
        'Bạn sẽ đọc và trả lời câu hỏi trong từng đoạn văn một',
        'Bạn chỉ được phép làm bài trong thời gian quy định',
      ];
  }
}

/** Phase 'guide' — port IntroQuestionLayout: title-block + info + đường kẻ
 * gray20 + 2 UserGuideInfo + ActionBtn. */
function GuidePhase({ part, onStart, loading }: Omit<PreparationPageProps, 'phase'> & { part: PartSummary }) {
  return (
    <div style={{ display: 'grid', gridAutoRows: 'max-content', gap: 24 }}>
      <div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'max-content minmax(0, 1fr)',
            alignItems: 'center',
            marginBottom: 16,
            gap: 12,
          }}
        >
          <SkillIcon skill={part.skill} size={28} />
          <span style={{ fontSize: 24, lineHeight: '32px', fontWeight: 600, color: colorsV2.black100 }}>
            {part.name}
          </span>
        </div>
        <HorizontalInfo items={partInfoItems(part)} />
      </div>
      <div style={{ height: 1, width: '100%', backgroundColor: colorsV2.gray20 }} aria-hidden="true" />
      <UserGuideInfo title="Hướng dẫn làm bài" content={guideInstructions(part)} />
      <UserGuideInfo title="Thông tin bài test" content={testInfo(part)} />
      <ActionButtonRow label="Bắt đầu" onClick={() => onStart?.()} loading={loading} />
    </div>
  );
}

/** Nút phát âm thanh mẫu — port ProgressButtonAudioPlayer (đơn giản hoá: play
 * toggle HTMLAudioElement; jsdom/test không có audio → best-effort). */
function AudioCheckButton() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    try {
      void audio.play()?.catch(() => setPlaying(false));
    } catch {
      setPlaying(false);
    }
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- audio mẫu không có caption */}
      <audio
        ref={audioRef}
        src={DEVICE_CHECK_AUDIO_URL}
        onEnded={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-pressed={playing}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          height: 44,
          padding: '0 20px',
          borderRadius: 10,
          border: `1px solid ${colorsV2.blue20}`,
          backgroundColor: colorsV2.blue10,
          color: colorsV2.blue100,
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        {playing ? 'Đang phát…' : 'Nhấn để nghe'}
      </button>
    </span>
  );
}

/** Phase 'device' — port ListeningPreparation / SpeakingPreparation. */
function DevicePhase({ part, onStart, loading }: Omit<PreparationPageProps, 'phase'> & { part: PartSummary }) {
  const isListening = part.skill === 'listening';
  return (
    <div style={{ display: 'grid', gridAutoRows: 'max-content', gap: 32 }}>
      <p style={{ margin: '0 0 16px', fontSize: 24, lineHeight: '32px', fontWeight: 600, color: colorsV2.black100 }}>
        {isListening ? 'Kiểm tra thiết bị nghe' : 'Kiểm tra Microphone'}
      </p>
      {isListening ? (
        <>
          <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: colorsV2.black100 }}>
            Thử phát âm thanh bên dưới để kiểm tra thiết bị nghe của bạn.
          </p>
          <AudioCheckButton />
          <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: colorsV2.black70 }}>
            Nếu bạn không thể nghe được âm thanh, hãy thử kiểm tra lại tai nghe, loa ngoài xem đã kết nối
            ổn định, hay có trục trặc gì không
          </p>
        </>
      ) : (
        <>
          <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: colorsV2.black100 }}>
            Nhấn ghi âm và nói bất kì từ gì để kiểm tra Microphone của bạn.
          </p>
          <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: colorsV2.black70 }}>
            Sau khi ghi âm, nếu bạn không thể nghe được giọng của mình, hãy kiểm tra lại Microphone xem đã
            kết nối chưa. Nhớ kiểm tra cả thiết bị nghe bạn nhé!
          </p>
        </>
      )}
      <ActionButtonRow label="Tiếp Tục" onClick={() => onStart?.()} loading={loading} />
    </div>
  );
}

export function PreparationPage({ part, phase = 'guide', onStart, loading }: PreparationPageProps) {
  // Part chưa có (edge dữ liệu: form rỗng) — giữ khung + nút để flow không kẹt.
  const safePart: PartSummary =
    part ?? { skill: 'reading', name: 'Reading', questionCount: 0, sectionCount: 0, durationSec: 0 };
  return (
    <ExamFlowStatePageLayout showLogo={false}>
      <div style={{ backgroundColor: colorsV2.white100 }}>
        <FixedWidthContent width={680}>
          <div style={{ padding: '48px 0' }}>
            {phase === 'device' ? (
              <DevicePhase part={safePart} onStart={onStart} loading={loading} />
            ) : (
              <GuidePhase part={safePart} onStart={onStart} loading={loading} />
            )}
          </div>
        </FixedWidthContent>
      </div>
    </ExamFlowStatePageLayout>
  );
}
