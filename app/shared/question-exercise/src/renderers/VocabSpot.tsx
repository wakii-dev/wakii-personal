// 45/55. vocab-spot — port doltech VocabSpotPage (BlockItemVocabSpotAnswer —
// ảnh trong container minWidth/minHeight theo dimensionConfig + FloatingSpot
// absolute: toạ độ % = 100×x/containerWidth; SPOT tròn 44 (ItemHotspotBlank
// Spot: padding 4, dashed 2px primaryAlpha60, content 44 nền white60 shadow
// inset white90; selected dashed blueAlpha80 + content blue100) hoặc AREA
// w×h (ItemHotspotBlankArea radius 12); correct/incorrect green/red — branch
// submitted, engine). doltech setUserAnswers toggle push/remove.
//
// Value contract (HOI-9): ordered-ids — các spot key đã chọn theo thứ tự bấm.
import type { ExerciseRendererProps } from '../registry';
import type { VocabSpotQuestion } from '../types';
import { asOrderedIds } from '../types';
import { colorsV2 } from '../../../dol-theme';
import { ExerciseCard, ExerciseHeading, useExerciseStyles } from './shared';

export function VocabSpot({ question, value, onChange, disabled }: ExerciseRendererProps) {
  useExerciseStyles();
  const q = question as VocabSpotQuestion;
  const selectedKeys = asOrderedIds(value);
  const selectedSet = new Set(selectedKeys);

  const toggle = (spotKey: string) => {
    if (disabled) return;
    onChange(
      selectedSet.has(spotKey)
        ? selectedKeys.filter((key) => key !== spotKey)
        : [...selectedKeys, spotKey],
    );
  };

  return (
    <ExerciseCard testId="vocab-spot-card">
      <ExerciseHeading title={q.title} hint={q.hint} />
      {/* BlockItemVocabSpotAnswer — MainContent relative + FloatingSpot inset 0 */}
      <div className="answer-selection-spot" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'relative', overflowX: 'auto' }}>
          <div
            data-testid="vocab-spot-image"
            style={{ minWidth: q.containerWidth, minHeight: q.containerHeight }}
          >
            <img
              src={q.image.path}
              alt={q.image.name ?? ''}
              style={{ maxWidth: '100%', maxHeight: 500, borderRadius: 16 }}
            />
          </div>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
            {q.spots.map((spot) => {
              const xPercentage = (100 * spot.x) / q.containerWidth;
              const yPercentage = (100 * spot.y) / q.containerHeight;
              const selected = selectedSet.has(spot.key);
              const isArea = q.spotType === 'area';
              return (
                <span
                  key={spot.key}
                  data-testid={`vocab-spot-item-${spot.key}`}
                  role="button"
                  aria-pressed={selected}
                  onClick={() => toggle(spot.key)}
                  className={[
                    'item-hotspot-blank',
                    isArea ? 'area' : 'spot',
                    selected ? 'selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    position: 'absolute',
                    top: `${yPercentage}%`,
                    left: `${xPercentage}%`,
                    padding: 4,
                    borderRadius: isArea ? 12 : 999,
                    border: `2px dashed ${selected ? colorsV2.blueAlpha80 : colorsV2.primaryAlpha60}`,
                    background: 'transparent',
                    cursor: disabled ? 'default' : 'pointer',
                    width: isArea ? spot.width : undefined,
                    height: isArea ? spot.height : undefined,
                    boxSizing: 'border-box',
                  }}
                >
                  <span
                    className="blank-content"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: isArea ? '100%' : 44,
                      height: isArea ? '100%' : 44,
                      padding: 8,
                      borderRadius: isArea ? 12 : 999,
                      backgroundColor: selected ? colorsV2.blue100 : colorsV2.white60,
                      boxSizing: 'border-box',
                    }}
                  />
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </ExerciseCard>
  );
}
