// doltech/SectionCard — port LayoutAdminSectionCard + LayoutAdminSectionHeaderGeneral
// (doltech): card radius 16, header title semi-bold 16-24 + divider, body
// padding 16. GroupItem 2-col grid (DataEntryBasicInfo.GroupItem).
import type { ReactNode } from 'react';

export function SectionCard(props: { title: string; children: ReactNode; extra?: ReactNode }) {
  const { title, children, extra } = props;
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid #f3f4f6',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 16px 12px',
          borderBottom: '1px solid #f3f4f6',
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 600, color: '#111827' }}>{title}</span>
        {extra}
      </div>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 24 }}>
        {children}
      </div>
    </div>
  );
}

/** Doltech GroupItem — grid 2 cột gap 16 (DataEntryBasicInfo). */
export function GroupItem(props: { children: ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
      {props.children}
    </div>
  );
}

/** ButtonDataEntryPublishFor — pill chọn target publish: nền trắng viền gray
 * radius 12, selected = nền blue chữ trắng (port 1:1 visual). */
export function PublishForPill(props: {
  text: string;
  icon?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { text, icon, selected, disabled, onClick } = props;
  return (
    <button
      type="button"
      className={`button-data-entry-publish-for${selected ? ' selected' : ''}`}
      onClick={() => !disabled && onClick()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '12px 18px',
        background: disabled ? '#d1d5db' : selected ? '#2563eb' : '#fff',
        color: selected || disabled ? '#fff' : '#111827',
        border: selected || disabled ? 'none' : '2px solid #e5e7eb',
        borderRadius: 12,
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
        fontSize: 14,
        fontWeight: 600,
      }}
    >
      {icon && <span style={{ fontSize: 16 }}>{icon}</span>}
      {text}
    </button>
  );
}
