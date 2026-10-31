// SheetOfflineInputPage — màn OFFLINE_INPUT của kiosk sheet (WEAVER port
// doltech /sheet/final-test/[id]/offline-input.tsx → SubmitOnlineFinalTestIELTS
// viewMode="student-input"). Doltech là answer-sheet per question + upload ảnh
// bài làm; kiosk wakii thu gọn theo contract HOI-11: NHẬP ĐIỂM GIẤY per part —
// TOEIC L/R (5–495), SAT R/W + Math (200–800), final-test per skill (0–100),
// validate số nguyên trong range của từng part (validatePaperScores).
import { useState } from 'react';
import { Alert, Button, Field, Input } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { validatePaperScores, type SheetInfo } from './sheet-model';

export interface SheetOfflineInputPageProps {
  sheet: SheetInfo;
  /** OFFLINE_INPUT → OFFLINE_SUBMITTED — chỉ gọi khi toàn bộ part hợp lệ. */
  onSubmitScores: (scores: Record<string, number>, total: number) => void;
  /** OFFLINE_INPUT → LOGIN (quay lại màn mã đề). */
  onCancel: () => void;
}

export function SheetOfflineInputPage({ sheet, onSubmitScores, onCancel }: SheetOfflineInputPageProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setPart = (key: string, next: string) => {
    setValues((prev) => ({ ...prev, [key]: next }));
    // Sửa part → xoá lỗi part đó (errors còn lại giữ đến lần submit sau)
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePaperScores(sheet.parts, values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    onSubmitScores(check.values, check.total);
  };

  // Preview tổng — chỉ tính các part đã hợp lệ (chưa đủ thì hiện dấu —)
  const preview = validatePaperScores(sheet.parts, values);

  return (
    <div style={{ width: 412, maxWidth: 'calc(100vw - 32px)', margin: '0 auto', padding: '48px 0', display: 'grid', gap: 24 }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 600, color: colorsV2.black100 }}>
          Nhập điểm bài làm giấy
        </h1>
        <p style={{ margin: 0, fontSize: 16, lineHeight: '28px', color: colorsV2.black80 }}>
          {sheet.title} — nhập điểm từng phần theo phiếu trả lời của học viên
        </p>
      </div>

      <form aria-label="Form nhập điểm giấy" onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
        {sheet.parts.map((part) => (
          <Field
            key={part.key}
            label={`Điểm ${part.label}`}
            htmlFor={`sheet-score-${part.key}`}
            hint={`Điểm ${part.label}: số nguyên từ ${part.min} đến ${part.max}`}
            error={errors[part.key]}
            required
          >
            <Input
              id={`sheet-score-${part.key}`}
              name={part.key}
              value={values[part.key] ?? ''}
              placeholder={`${part.min}–${part.max}`}
              inputMode="numeric"
              autoComplete="off"
              invalid={errors[part.key] !== undefined}
              onChange={(e) => setPart(part.key, e.target.value)}
            />
          </Field>
        ))}

        {Object.keys(errors).length > 0 && (
          <Alert
            type="error"
            variant="outlined"
            message="Điểm chưa hợp lệ — vui lòng kiểm tra các phần được đánh dấu đỏ."
          />
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderRadius: 12,
            border: `1px solid ${colorsV2.gray20}`,
            backgroundColor: colorsV2.white100,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: '24px', color: colorsV2.black100 }}>
            Tổng điểm (tối đa {sheet.totalMax})
          </span>
          <span style={{ fontSize: 20, lineHeight: '28px', fontWeight: 700, color: colorsV2.black100 }}>
            {preview.ok ? preview.total : '—'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <Button onClick={onCancel}>Quay lại</Button>
          <Button htmlType="submit" type="primary" style={{ flex: 1 }}>
            Lưu điểm
          </Button>
        </div>
      </form>
    </div>
  );
}

// ── OFFLINE_SUBMITTED — terminal của nhánh giấy ──────────────────────────────

export function SheetOfflineSubmittedContent({
  sheet,
  onDone,
}: {
  sheet: SheetInfo;
  onDone: () => void;
}) {
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 16, padding: '96px 16px' }}>
      <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 600, color: colorsV2.black100 }}>
        Đã lưu điểm bài làm giấy
      </h1>
      <p style={{ margin: 0, maxWidth: 460, textAlign: 'center', fontSize: 16, lineHeight: '24px', color: colorsV2.black80 }}>
        Điểm của {sheet.title} đã được ghi lại. Hệ thống sẽ tổng hợp và gửi kết quả cho học viên.
      </p>
      <Button type="primary" onClick={onDone}>
        Kết thúc
      </Button>
    </div>
  );
}
