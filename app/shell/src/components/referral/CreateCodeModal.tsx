// CreateCodeModal — port ModalCreateReferralPersonal doltech (2 step):
//   1. creating — form Họ và tên / Số điện thoại / Email (FormGroupCreateReferral
//      + FormItem{Fullname,Phone,Email}) + footer Hủy / Tạo mã.
//   2. created  — success "Đã tạo mã giới thiệu cá nhân" + ElementBlockCode
//      (mã + copy + message giảm giá/hạn) + note SMS/Zalo.
// CONTRACT: POST /api/referral/v1/overview/codes body
//   {referredName, referredPhone, referredEmail, type:'PERSONAL'} → {id, codeId}
// Service chưa có → fixture-local: sinh mã DOL-XXXXXX, trả về qua onCreateCode
// (OverviewPage tự append dòng mới vào danh sách).
import { useMemo, useState } from 'react';
import type { ReferralProgramInfo } from '../../pages/referral/referral-api';
import { formatDateVi, formatMoney } from '../../pages/referral/referral-api';
import { colorsV2, dolTextStyle, flexGap, verticalSpace } from './referral-tokens';
import { DolButton, DolField, ModalFooterButtons, ModalHeaderSimple, ModalOverlay } from './referral-ui';
import { IconCopy } from './referral-icons';

export interface CreateCodeModalProps {
  open?: boolean;
  /** Chương trình valid (getAdminProgramValidTest) — message giảm giá/thưởng. */
  program?: ReferralProgramInfo;
  onCancel?: () => void;
  /** Gọi khi tạo thành công (fixture-local hôm nay, live mutation khi svc có). */
  onCreated?: (codeId: string) => void;
}

/** Sinh mã cá nhân fixture — thay response {id, codeId} của service tương lai. */
function generateFixtureCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tail = '';
  for (let i = 0; i < 6; i += 1) {
    tail += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DOL-${tail}`;
}

/** ElementBlockCode port — khối mã đứt nét (dashed) + copy + message. */
function ElementBlockCode({ codeId, message }: { codeId: string; message: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      data-testid="referral-created-code"
      style={{
        ...verticalSpace(12),
        justifyItems: 'center',
        width: '100%',
        padding: '20px 24px',
        border: `1px dashed ${colorsV2.primary100}`,
        borderRadius: 16,
        backgroundColor: colorsV2.primary5,
      }}
    >
      <div style={{ ...flexGap(8), alignItems: 'center' }}>
        <span style={{ ...dolTextStyle('bold/24-32', 'primary100'), letterSpacing: '0.08em' }}>
          {codeId}
        </span>
        <button
          type="button"
          aria-label={`Copy mã ${codeId}`}
          onClick={() => {
            try {
              navigator.clipboard?.writeText(codeId);
            } catch {
              /* jsdom không có clipboard */
            }
            setCopied(true);
          }}
          style={{
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            padding: 4,
            display: 'flex',
            color: colorsV2.primary100,
          }}
        >
          <IconCopy size={18} />
        </button>
      </div>
      <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSubtle'), textAlign: 'center', margin: 0 }}>
        {message}
      </p>
      {copied && <span style={dolTextStyle('regular/12-16', 'textColorSuccessPrimary')}>Đã copy mã</span>}
    </div>
  );
}

export function CreateCodeModal({ open = true, program, onCancel, onCreated }: CreateCodeModalProps) {
  const [fullname, setFullname] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();

  const rewardMessage = useMemo(() => {
    const p = program?.program;
    if (!p) return undefined;
    return (
      `Bạn sẽ nhận được ${formatMoney(p.rewardAmount)}đ sau khi buổi học đầu tiên của ${fullname || 'người được giới thiệu'} diễn ra được ${p.eligibleDay} ngày.`
    );
  }, [program, fullname]);

  if (!open) return null;

  const canSubmit = fullname.trim().length > 0 && phone.trim().length > 0;

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(undefined);
    // TODO(contract): POST /api/referral/v1/overview/codes — service chưa có,
    // fixture-local sinh mã + trả success (doltech: createUserCode → {id}).
    const code = generateFixtureCode();
    setSubmitting(false);
    setCreatedCode(code);
    onCreated?.(code);
  };

  if (createdCode) {
    const p = program?.program;
    return (
      <ModalOverlay onOverlayClick={onCancel} className="modal-create-referral-personal">
        <ModalHeaderSimple text="Tạo mã giới thiệu" onClose={onCancel} />
        <div
          style={{
            ...verticalSpace(16),
            alignItems: 'center',
            justifyItems: 'center',
            padding: '24px 32px 32px',
            textAlign: 'center',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              backgroundColor: colorsV2.green10,
              color: colorsV2.green100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 30,
            }}
          >
            ✓
          </div>
          <h4 style={{ ...dolTextStyle('semi-bold/24-32', 'textColorNeutralPrimary'), margin: 0 }}>
            Đã tạo mã giới thiệu cá nhân
          </h4>
          <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSubtle'), margin: 0, maxWidth: 420 }}>
            {rewardMessage}
          </p>
          <ElementBlockCode
            codeId={createdCode}
            message={`${fullname || 'Người được giới thiệu'} sẽ được giảm ${formatMoney(p?.discountAmount)}đ học phí khi sử dụng mã này để đăng ký khóa học đầu tiên tại DOL. Ngày hết hạn: ${formatDateVi(program?.program?.period?.to)}`}
          />
          <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSubtle'), margin: 0 }}>
            Người được giới thiệu sẽ nhận mã qua tin nhắn SMS và Zalo từ hệ thống.
          </p>
          <DolButton variant="primary" text="Xong" onClick={onCancel} data-testid="referral-create-code-done" />
        </div>
      </ModalOverlay>
    );
  }

  return (
    <ModalOverlay onOverlayClick={onCancel} className="modal-create-referral-personal">
      <ModalHeaderSimple text="Tạo mã giới thiệu" onClose={onCancel} />
      <div style={{ ...verticalSpace(20), padding: '24px 32px' }}>
        <DolField
          label="Họ và tên"
          placeholder="Nhập họ và tên người được giới thiệu"
          value={fullname}
          onChange={(e) => setFullname(e.target.value)}
          data-testid="referral-create-code-fullname"
        />
        <DolField
          label="Số điện thoại"
          placeholder="Nhập số điện thoại"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          data-testid="referral-create-code-phone"
        />
        <DolField
          label="Email"
          placeholder="Nhập email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          data-testid="referral-create-code-email"
        />
        {rewardMessage && (
          <p style={{ ...dolTextStyle('regular/14-20', 'textColorNeutralSecondary'), margin: 0 }}>
            {rewardMessage}
          </p>
        )}
        {error && <p style={{ ...dolTextStyle('regular/14-20', 'red100'), margin: 0 }}>{error}</p>}
      </div>
      <ModalFooterButtons
        okText="Tạo mã"
        okDisabled={!canSubmit}
        okLoading={submitting}
        onCancel={onCancel}
        onOk={handleSubmit}
      />
    </ModalOverlay>
  );
}
