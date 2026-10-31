// SubTabBar — nav phụ trong từng area console (mirror AdminReferralLayoutStateful
// activeKey doltech: mỗi page lá = 1 sub-tab, key CHÍNH LÀ menuId doltech).
// role=tablist riêng cho a11y. Styling scoped `rfo-subtabs-*`, MỌI màu colorsV2.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

export interface ReferralSubTab {
  label: string;
  /** activeKey getLayout page doltech tương ứng — cũng là key của sub-tab. */
  menuId: string;
}

export function SubTabBar({
  tabs,
  activeKey,
  onChange,
  ariaLabel,
}: {
  tabs: ReadonlyArray<ReferralSubTab>;
  activeKey: string;
  onChange: (menuId: string) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="rfo-subtabs">
      {tabs.map((tab) => (
        <button
          key={tab.menuId}
          type="button"
          role="tab"
          aria-selected={tab.menuId === activeKey}
          className={`rfo-subtab${tab.menuId === activeKey ? ' active' : ''}`}
          onClick={() => onChange(tab.menuId)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export const SUB_TABS_CSS = `
.rfo-subtabs { display: inline-flex; flex-wrap: wrap; gap: 8px; }
.rfo-subtab { border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; color: ${colorsV2.gray120}; cursor: pointer; padding: 6px 14px; border-radius: 20px; font-size: 13px; line-height: 20px; font-weight: 500; }
.rfo-subtab:hover { color: ${colorsV2.primary100}; border-color: ${colorsV2.primary100}; }
.rfo-subtab.active { background: ${colorsV2.primary100}; border-color: ${colorsV2.primary100}; color: ${colorsV2.white100}; font-weight: 600; }
`;
