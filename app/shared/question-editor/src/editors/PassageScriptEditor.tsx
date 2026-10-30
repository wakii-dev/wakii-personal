// PassageScriptEditor — passage (reading) / script (listening) editing
// (S3a-T3 Step 4). Cấp GROUP/section — không phải question: 1 đề đọc gắn
// passage, 1 đề nghe gắn script; questions tham chiếu group. Model v1:
// title + paragraphs (tách bằng dòng trống) — Slate upgrade khi editor-kit
// ra đời (W2 order). Cả hai vai trò dùng 1 component (deep-read: passage và
// script là cùng asset text + nhãn khác nhau).
import { Flex, Input, Textarea } from '@wakii/ui-kit';

export interface PassageDoc {
  title: string;
  paragraphs: string[];
}

export function emptyPassageDoc(): PassageDoc {
  return { title: '', paragraphs: [''] };
}

export function PassageScriptEditor(props: {
  label?: string;
  value: PassageDoc;
  disabled?: boolean;
  onChange: (next: PassageDoc) => void;
}) {
  const { label = 'Passage / Script', value, disabled, onChange } = props;
  return (
    <Flex vertical gap={8}>
      <strong>{label}</strong>
      <Input
        aria-label="Tiêu đề passage"
        disabled={disabled}
        placeholder="Tiêu đề"
        value={value.title}
        onChange={(e) => onChange({ ...value, title: e.target.value })}
      />
      <Textarea
        aria-label="Nội dung passage"
        disabled={disabled}
        rows={8}
        value={value.paragraphs.join('\n\n')}
        placeholder={'Nội dung. Các đoạn tách bằng dòng trống.'}
        onChange={(e) => onChange({ ...value, paragraphs: e.target.value.split(/\n\s*\n/) })}
      />
      <span style={{ fontSize: 12, opacity: 0.7 }}>
        {value.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length} từ
      </span>
    </Flex>
  );
}
