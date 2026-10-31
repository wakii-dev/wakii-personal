// VocabWordCard — port doltech libs/ui/.../student-view/components/VocabWordCard
// (+Compact/Expand): card trắng radius 12 viền borderColorNeutralPrimary, hover đổi
// viền highlight; số thứ tự + enWord semi-bold + viWords; nút phát âm (S2 TTS —
// placeholder disabled kèm Tooltip); click expand hiện IPA + câu ví dụ.
import { useState } from 'react';
import { Button, Tooltip } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { VocabItemInput } from '../../api';

const css = `
.wkq-amt-vocab {
  padding: 16px 20px;
  background-color: ${colorsV2.white100};
  border-radius: 12px;
  border: 1px solid ${colorsV2.borderColorNeutralPrimary};
  display: grid;
  grid-template-columns: 28px 1fr auto;
  align-items: start;
  column-gap: 8px;
  cursor: pointer;
}
.wkq-amt-vocab:hover {
  border-color: ${colorsV2.borderColorNeutralHighlight};
}
.wkq-amt-vocab__index {
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutralAlpha70};
}
.wkq-amt-vocab__word {
  margin: 0;
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutral180};
}
.wkq-amt-vocab__meaning {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  color: ${colorsV2.neutralAlpha70};
}
.wkq-amt-vocab__detail {
  grid-column: 1 / -1;
  display: grid;
  gap: 4px;
}
.wkq-amt-vocab__ipa {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  color: ${colorsV2.gray140};
}
.wkq-amt-vocab__example {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-style: italic;
  color: ${colorsV2.neutralAlpha70};
}
`;

interface VocabWordCardProps {
  vocab: VocabItemInput;
  index: number;
}

export function VocabWordCard({ vocab, index }: VocabWordCardProps) {
  const [expanded, setExpanded] = useState(false);
  const meaning = vocab.viWords?.join(' / ');
  return (
    <>
      <style>{css}</style>
      <div
        className="wkq-amt-vocab"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`Từ vựng ${vocab.enWord}`}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
      >
        <span className="wkq-amt-vocab__index" aria-hidden="true">
          {index + 1}.
        </span>
        <div>
          <p className="wkq-amt-vocab__word">{vocab.enWord}</p>
          {meaning && <p className="wkq-amt-vocab__meaning">{meaning}</p>}
          {expanded && (
            <div className="wkq-amt-vocab__detail">
              {vocab.transcription && <p className="wkq-amt-vocab__ipa">{vocab.transcription}</p>}
              {vocab.example && <p className="wkq-amt-vocab__example">{vocab.example}</p>}
            </div>
          )}
        </div>
        <Tooltip title="Nghe phát âm (S2 — tích hợp TTS)">
          {/* span bọc để Tooltip có trigger khi Button disabled (disabled không bubble event) */}
          <span>
            <Button size="small" disabled aria-label={`Nghe phát âm ${vocab.enWord}`}>
              Nghe
            </Button>
          </span>
        </Tooltip>
      </div>
    </>
  );
}
