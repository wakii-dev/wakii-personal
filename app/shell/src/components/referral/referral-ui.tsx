// referral-ui.tsx — primitive dùng chung khu referral portal, port khối figma
// doltech mà wakii chưa có ui-kit tương đương:
//   ModalPortalLayoutCenterScrollable + ModalContentLayoutCenterCustomWidth
//   (overlay + card 560/radius 20) · ModalHeaderContentSimpleText /
//   ModalHeaderContentChildPage (back) · ModalFooterContentButtonGroups ·
//   ButtonGeneral (primary/secondary large) · TextLink (blue) · InputGroupSolid
//   + InputSolid (label uppercase + input nền neutral10).
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { useEffect } from 'react';
import { colorsV2, dolInputStyle, dolTextStyle, flexGap } from './referral-tokens';
import { IconArrowLeft, IconClose } from './referral-icons';

// ─── ButtonGeneral port (primary / secondary, size large) ─────────────────────

interface DolButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Kiểu ButtonGeneral doltech — đổi tên khỏi `type` native của <button>. */
  variant?: 'primary' | 'secondary';
  size?: 'large' | 'medium';
  loading?: boolean;
  text?: string;
}

/** ButtonGeneral doltech: primary nền primary100 chữ trắng; secondary viền. */
export function DolButton({
  variant = 'primary',
  size = 'large',
  loading = false,
  text,
  children,
  disabled,
  style,
  ...rest
}: DolButtonProps) {
  const isPrimary = variant === 'primary';
  const base: React.CSSProperties = {
    cursor: disabled || loading ? 'not-allowed' : 'pointer',
    borderRadius: 8,
    border: 'none',
    opacity: disabled || loading ? 0.5 : 1,
    padding: size === 'large' ? '10px 20px' : '8px 16px',
    backgroundColor: isPrimary ? colorsV2.primary100 : 'transparent',
    color: isPrimary ? colorsV2.white100 : colorsV2.primary100,
    boxShadow: isPrimary ? 'none' : `inset 0 0 0 1px ${colorsV2.primary100}`,
    ...dolTextStyle(size === 'large' ? 'medium/16-24' : 'medium/14-20'),
    ...style,
  };
  return (
    <button type="button" disabled={disabled || loading} style={base} {...rest}>
      {loading ? 'Đang tải...' : (text ?? children)}
    </button>
  );
}

/** TextLink doltech (color blue) — action-link "Thêm ngân hàng" / "Đổi hình thức". */
export function DolTextLink({
  text,
  iconRight,
  onClick,
  'data-testid': testId,
}: {
  text: string;
  iconRight?: ReactNode;
  onClick?: () => void;
  'data-testid'?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      style={{
        ...flexGap(4),
        cursor: 'pointer',
        border: 'none',
        backgroundColor: 'transparent',
        padding: 0,
        ...dolTextStyle('medium/14-20', 'blue100'),
      }}
    >
      {text}
      {iconRight}
    </button>
  );
}

// ─── Input port (InputGroupSolid + InputSolid + label uppercase) ──────────────

interface DolFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Label uppercase phía trên (InputGroupSolid labelContent). */
  label: string;
  /** Ghi chú mờ cạnh label (vd "Tối đa 3.000.000đ/tháng"). */
  hint?: string;
  error?: string;
}

export function DolField({ label, hint, error, style, ...rest }: DolFieldProps) {
  return (
    <label style={{ display: 'grid', rowGap: 6 }}>
      <span style={{ ...flexGap(8), alignItems: 'center' }}>
        <span style={{ ...dolTextStyle('medium/14-20', 'gray180'), textTransform: 'uppercase' }}>
          {label}
        </span>
        {hint && <span style={dolTextStyle('regular/14-16', 'gray120')}>{hint}</span>}
      </span>
      <input {...rest} style={{ ...dolInputStyle, ...style }} />
      {error && <span style={dolTextStyle('regular/12-16', 'red100')}>{error}</span>}
    </label>
  );
}

/** Select ngân hàng (SelectSolidSelection port — native select, style InputSolid). */
export function DolSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label style={{ display: 'grid', rowGap: 6 }}>
      <span style={{ ...dolTextStyle('medium/14-20', 'gray180'), textTransform: 'uppercase' }}>
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        style={{ ...dolInputStyle, cursor: 'pointer', appearance: 'auto' }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// ─── Modal portal port (center scrollable + card custom width) ────────────────

/**
 * ModalPortalLayoutCenterScrollable + ModalContentLayoutCenterCustomWidth:
 * overlay blackTransparent50, card trắng radius 20, width props (doltech 560),
 * overlay click = cancel. Scroll body 460px như InputMoney/InputBankAccount.
 */
export function ModalOverlay({
  width = 560,
  onOverlayClick,
  children,
  className,
}: {
  width?: number;
  onOverlayClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOverlayClick?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOverlayClick]);

  return (
    <div
      className={className}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '40px 16px',
        overflowY: 'auto',
        backgroundColor: colorsV2.blackTransparent50,
      }}
      onClick={onOverlayClick}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          width,
          maxWidth: '100%',
          backgroundColor: colorsV2.white100,
          borderRadius: 20,
          position: 'relative',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** ModalHeader + ModalHeaderContentSimpleText — tiêu đề trái, close phải. */
export function ModalHeaderSimple({
  text,
  onClose,
}: {
  text: string;
  onClose?: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '20px 32px 0',
      }}
    >
      <h3 style={dolTextStyle('semi-bold/20-28', 'gray180')}>{text}</h3>
      {onClose && (
        <button
          type="button"
          aria-label="Đóng"
          onClick={onClose}
          style={{
            border: 'none',
            backgroundColor: 'transparent',
            cursor: 'pointer',
            display: 'flex',
            color: colorsV2.gray100,
            padding: 4,
          }}
        >
          <IconClose size={20} />
        </button>
      )}
    </div>
  );
}

/** ModalHeader + ModalHeaderContentChildPage — back + tiêu đề, border-bottom. */
export function ModalHeaderChildPage({
  text,
  onBack,
}: {
  text: string;
  onBack?: () => void;
}) {
  return (
    <div
      style={{
        ...flexGap(12),
        alignItems: 'center',
        padding: '20px 32px',
        borderBottom: `1px solid ${colorsV2.gray20}`,
      }}
    >
      <button
        type="button"
        aria-label="Quay lại"
        onClick={onBack}
        style={{
          border: 'none',
          backgroundColor: 'transparent',
          cursor: 'pointer',
          display: 'flex',
          color: colorsV2.gray120,
          padding: 4,
        }}
      >
        <IconArrowLeft size={20} />
      </button>
      <h3 style={dolTextStyle('semi-bold/20-28', 'gray180')}>{text}</h3>
    </div>
  );
}

/** ModalFooter + ButtonGroups align right — "Hủy" secondary + chính primary. */
export function ModalFooterButtons({
  cancelText = 'Hủy',
  okText = 'Xác nhận',
  okType = 'primary',
  okDisabled,
  okLoading,
  onCancel,
  onOk,
}: {
  cancelText?: string;
  okText?: string;
  okType?: 'primary' | 'secondary';
  okDisabled?: boolean;
  okLoading?: boolean;
  onCancel?: () => void;
  onOk?: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        gap: 12,
        padding: '0 32px 24px',
      }}
    >
      <DolButton variant="secondary" text={cancelText} onClick={onCancel} />
      <DolButton
        variant={okType}
        text={okText}
        disabled={okDisabled}
        loading={okLoading}
        onClick={onOk}
        data-testid="referral-modal-ok"
      />
    </div>
  );
}
