// BandBadge — port doltech libs/ui/.../student-view/components/BandBadge:
// pill nền golden100 (dol-theme), chữ trắng bold 12/16, icon laurel 2 bên
// (wakii dùng Icon 'star' — ui-kit không có laurel; màu 100% token).
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { formatBand } from '../../do-test/model';

const css = `
.wkq-amt-band-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 16px;
  background: ${colorsV2.golden100};
  color: ${colorsV2.white100};
  font-weight: 600;
  font-size: 12px;
  line-height: 16px;
}
`;

export function BandBadge({ band }: { band: number }) {
  return (
    <>
      <style>{css}</style>
      <span className="wkq-amt-band-badge" aria-label={`Band ${formatBand(band)}`}>
        <Icon name="star" aria-hidden={true} />
        BAND {formatBand(band)}
        <Icon name="star" aria-hidden={true} />
      </span>
    </>
  );
}
