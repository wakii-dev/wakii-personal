// SheetLoginPage — màn LOGIN của kiosk public sheet (WEAVER port doltech
// FinalTestCourseSheetLoginPage + LoginSATTest + login.tsx guard):
//  - Doltech đăng nhập Google; kiosk wakii dùng MÃ ĐỀ THI (contract HOI-11 —
//    máy chung, không tài khoản cá nhân). Copy giữ nhịp doltech: logo +
//    "👋 Chào mừng đến bài kiểm tra … của Wakii English !!!" + helper + nút.
//  - closedAt quá khứ → SheetExpiredContent (port ExpiredFinalTestPage).
// File này cũng export SheetKioskRoute — route tự chứa đọc :type/:id (coordinator
// wire `<Route path="/sheet/:type/:id" element={<SheetKioskRoute />} />`), kiosk
// chrome tối giản (header logo + nhãn kiosk, KHÔNG user menu — mandate HOI-11).
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Field, Input, Result, Spinner } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import type { ReactNode } from 'react';
import { ApiError, submitAttempt, type ExamAnswer, type ExamForm } from '../../exam-api';
import { clearExamDraft } from '../../components/exam/examDraft';
import { ExamFlowLogo } from '../../components/exam-flow/ExamFlowLayout';
import {
  canSheetTransition,
  isSheetClosed,
  isSheetType,
  sheetPartSummaries,
  usePublicSheet,
  useSheetForm,
  verifySheetTestCode,
  type SheetInfo,
  type SheetKioskFlowState,
} from './sheet-model';
import { SheetDoingPage, SheetStartPage } from './SheetStartPage';
import { SheetOfflineInputPage, SheetOfflineSubmittedContent } from './SheetOfflineInputPage';
import { SheetResultPage } from './SheetResultPage';

// ── Kiosk chrome — minimal header, no user menu ──────────────────────────────

export function SheetKioskChrome({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', backgroundColor: colorsV2.gray10 }}>
      {/* Header 64px trắng (shellGeometry.topbarHeight) — chỉ logo + nhãn kiosk,
          KHÔNG user menu/avatar (kiosk máy chung — mandate). */}
      <header
        style={{
          height: shellGeometry.topbarHeight,
          backgroundColor: colorsV2.white100,
          borderBottom: `1px solid ${colorsV2.gray20}`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 24px',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: 8,
            background: colorsV2.primary100,
            color: colorsV2.white100,
            fontWeight: 800,
            fontSize: 16,
          }}
        >
          W
        </span>
        <span style={{ fontSize: 16, lineHeight: '24px', fontWeight: 600, color: colorsV2.black100 }}>
          Wakii English
        </span>
        <span
          aria-hidden="true"
          style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: colorsV2.gray40 }}
        />
        <span style={{ fontSize: 14, lineHeight: '22px', color: colorsV2.neutral140 }}>
          Final Test Kiosk
        </span>
      </header>
      <main>{children}</main>
    </div>
  );
}

// ── Expired — port ExpiredFinalTestPage ──────────────────────────────────────

export function SheetExpiredContent({ sheet }: { sheet: SheetInfo }) {
  const closedAt = sheet.closedAt ? new Date(sheet.closedAt).toLocaleString('vi-VN') : '';
  return (
    <div style={{ display: 'grid', justifyItems: 'center', padding: '48px 16px', gap: 16 }}>
      <ExamFlowLogo />
      <p
        style={{
          margin: '32px 0 0',
          fontSize: 24,
          lineHeight: '32px',
          fontWeight: 600,
          color: colorsV2.black100,
        }}
      >
        Bài test đã hết hạn !!!
      </p>
      <p
        style={{
          margin: 0,
          maxWidth: 500,
          textAlign: 'center',
          fontSize: 16,
          lineHeight: '24px',
          color: colorsV2.black80,
        }}
      >
        Rất tiếc! Bài test này đã hết hạn vào lúc <b>{closedAt}</b>. Liên hệ giáo viên để gia hạn bài
        nhé.
      </p>
    </div>
  );
}

// ── Login (test code) ────────────────────────────────────────────────────────

export interface SheetLoginPageProps {
  sheet: SheetInfo;
  /** Mã đúng — LOGIN → START. */
  onEnterTest: () => void;
  /** Mở nhánh nhập điểm giấy — LOGIN → OFFLINE_INPUT. */
  onOfflineInput: () => void;
}

export function SheetLoginPage({ sheet, onEnterTest, onOfflineInput }: SheetLoginPageProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = verifySheetTestCode(sheet, code);
    if (!check.ok) {
      setError(check.error ?? 'Mã đề không đúng');
      return;
    }
    setError(null);
    onEnterTest();
  };

  // Port FinalTestCourseSheetLoginPage Main: grid center, content 412px
  // (max-width 100vw - 32px), gap 24 — logo + heading + helper + nút.
  return (
    <div style={{ display: 'grid', placeItems: 'center', width: '100%', padding: '48px 0' }}>
      <div style={{ width: 412, maxWidth: 'calc(100vw - 32px)', display: 'grid', gap: 24 }}>
        <div style={{ display: 'grid', justifyItems: 'center' }}>
          <ExamFlowLogo />
        </div>
        <h1
          style={{
            margin: '16px 0 0',
            fontSize: 24,
            lineHeight: '32px',
            fontWeight: 600,
            color: colorsV2.black100,
            textAlign: 'center',
          }}
        >
          👋 Chào mừng đến bài kiểm tra {sheet.title} của Wakii English !!!
        </h1>
        <p
          style={{
            margin: 0,
            fontSize: 16,
            lineHeight: '28px',
            color: colorsV2.black80,
            textAlign: 'center',
          }}
        >
          Vui lòng nhập mã đề thi in trên phiếu để bắt đầu làm bài test
        </p>

        <form aria-label="Form mã đề thi" onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
          <Field label="Mã đề thi" htmlFor="sheet-test-code" error={error ?? undefined} required>
            <Input
              id="sheet-test-code"
              name="testCode"
              value={code}
              placeholder="VD: TOEIC01"
              autoComplete="off"
              invalid={error !== null}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Button htmlType="submit" type="primary" block>
            Vào làm bài
          </Button>
        </form>

        <div style={{ display: 'grid', gap: 8 }}>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: '22px',
              color: colorsV2.neutral140,
              textAlign: 'center',
            }}
          >
            Học viên làm bài giấy? Giáo viên nhập điểm tại đây
          </p>
          <Button onClick={onOfflineInput}>Nhập điểm bài làm giấy</Button>
        </div>
      </div>
    </div>
  );
}

// ── Kiosk 404 ────────────────────────────────────────────────────────────────

function SheetNotFound({ type, id }: { type: string | null; id: string }) {
  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '64px 16px' }}>
      <Result status="404" title="Không tìm thấy đề thi" subTitle={`sheet: ${type ?? '?'} / ${id}`} />
    </div>
  );
}

// ── SheetKioskRoute — self-contained, đọc :type/:id (coordinator wire) ────────

/**
 * Kiosk flow LOGIN → START → DOING (ExamRunner) → RESULT; nhánh LOGIN →
 * OFFLINE_INPUT → OFFLINE_SUBMITTED; guard EXPIRED (closedAt). RESULT và
 * OFFLINE_SUBMITTED terminal — nút "Kết thúc" resetFlow về LOGIN cho học viên
 * tiếp theo (force, không qua SHEET_KIOSK_TRANSITIONS).
 */
export function SheetKioskRoute() {
  const params = useParams<{ type?: string; id?: string }>();
  const type = isSheetType(params.type) ? params.type : null;
  const id = params.id ?? '';

  const publicSheet = usePublicSheet(type, id);
  const sheet = publicSheet.sheet;
  const { form } = useSheetForm(sheet?.formId);

  const [state, setState] = useState<SheetKioskFlowState>('LOGIN');

  /** Transition theo bảng — edge không hợp lệ bị bỏ qua (contract test). */
  const transition = useCallback((next: SheetKioskFlowState) => {
    setState((prev) => (canSheetTransition(prev, next) ? next : prev));
  }, []);
  /** Reset kiosk cho học viên tiếp theo — force (RESULT là terminal). */
  const resetFlow = useCallback(() => setState('LOGIN'), []);

  // Guard hết hạn — port login.tsx: closedAt trước now → ExpiredFinalTestPage.
  const closed = sheet !== null && isSheetClosed(sheet);
  useEffect(() => {
    if (closed) setState('EXPIRED');
  }, [closed]);

  const submitMutation = useMutation({
    // Sheet public submit — cùng contract submitAttempt (idempotency do caller sinh)
    mutationFn: (vars: { attemptId: string; idempotencyKey: string; answers: ExamAnswer[] }) =>
      submitAttempt(vars.attemptId, vars.idempotencyKey, vars.answers),
    onSuccess: () => transition('RESULT'),
    onError: () => {
      /* giữ DOING — banner hiển thị trong runner (pattern TestFlowPage) */
    },
  });

  // Type route sai / id lạ và không có fixture → kiosk 404
  if (type === null || (!publicSheet.isPending && publicSheet.source === 'none')) {
    return (
      <SheetKioskChrome>
        <SheetNotFound type={type ?? params.type ?? null} id={id} />
      </SheetKioskChrome>
    );
  }

  // Đang load và chưa có fixture → spinner kiosk
  if (!sheet) {
    return (
      <SheetKioskChrome>
        <div style={{ display: 'grid', placeItems: 'center', padding: '96px 0' }}>
          <Spinner size="large" label="Đang tải đề thi" />
        </div>
      </SheetKioskChrome>
    );
  }

  const submitError = submitMutation.error;
  const submitBanner = submitError ? (
    <div style={{ padding: '8px 24px' }}>
      <Alert
        type="error"
        variant="outlined"
        message={
          submitError instanceof ApiError && submitError.status === 409
            ? 'Bài thi này đã được nộp từ một phiên khác.'
            : submitError instanceof ApiError && submitError.status === 401
              ? 'Phiên hết hạn — vui lòng gọi giáo viên kiểm tra.'
              : submitError instanceof Error
                ? submitError.message
                : 'Không nộp được bài.'
        }
      />
    </div>
  ) : undefined;

  switch (state) {
    case 'EXPIRED':
      return (
        <SheetKioskChrome>
          <SheetExpiredContent sheet={sheet} />
        </SheetKioskChrome>
      );
    case 'START':
      return (
        <SheetKioskChrome>
          <SheetStartPage
            sheet={sheet}
            parts={sheetPartSummaries(sheet, form)}
            onStart={() => transition('DOING')}
          />
        </SheetKioskChrome>
      );
    case 'DOING':
      // Full-bleed — runner có top bar riêng (quit X về login + dọn draft kiosk)
      return form ? (
        <SheetDoingPage
          form={form}
          submitting={submitMutation.isPending}
          banner={submitBanner}
          userName="Học viên"
          onQuit={() => {
            clearExamDraft(form.id);
            resetFlow();
          }}
          onSubmit={(answers) => {
            submitMutation.mutate({
              attemptId: form.mockAttemptId,
              idempotencyKey: crypto.randomUUID(),
              answers,
            });
          }}
        />
      ) : (
        <SheetKioskChrome>
          <div style={{ display: 'grid', placeItems: 'center', padding: '96px 0' }}>
            <Spinner size="large" label="Đang tải đề thi" />
          </div>
        </SheetKioskChrome>
      );
    case 'RESULT':
      return (
        <SheetKioskChrome>
          <SheetResultPage sheet={sheet} form={form} onFinished={resetFlow} />
        </SheetKioskChrome>
      );
    case 'OFFLINE_INPUT':
      return (
        <SheetKioskChrome>
          <SheetOfflineInputPage
            sheet={sheet}
            onCancel={() => transition('LOGIN')}
            onSubmitScores={() => transition('OFFLINE_SUBMITTED')}
          />
        </SheetKioskChrome>
      );
    case 'OFFLINE_SUBMITTED':
      return (
        <SheetKioskChrome>
          <SheetOfflineSubmittedContent sheet={sheet} onDone={resetFlow} />
        </SheetKioskChrome>
      );
    case 'LOGIN':
    default:
      return (
        <SheetKioskChrome>
          <SheetLoginPage
            sheet={sheet}
            onEnterTest={() => transition('START')}
            onOfflineInput={() => transition('OFFLINE_INPUT')}
          />
        </SheetKioskChrome>
      );
  }
}
