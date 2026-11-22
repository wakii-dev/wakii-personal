// doltech/StepNavbar — port 1:1 chrome của wizard data-entry doltech
// (USER DIRECTIVE — UI/UX GIỐNG doltech, port sang @wakii/ui-kit):
//   NavbarDataEntryCreateTestNav  → fixed 64px: [× close] [step items] [actions]
//   StepsItemDataEntryCreateTest  → step item: icon 40px + title + description
//                                   (waiting/in-progress/finished), layout
//                                   full cho current±1, simplify còn lại
//   StepsItemIcon                 → 40px circle: waiting = gray + số,
//                                   in-progress = green + số, finished =
//                                   green outline + check
// Mapping đầy đủ: docs/superpowers/evidence/s3a-t3-doltech-wizard-mapping.md
import type { ReactNode } from 'react';
import { Flex } from '@wakii/ui-kit';

export type DolStepState = 'waiting' | 'in-progress' | 'finished';

export const STEP_DESCRIPTION: Record<DolStepState, string> = {
  waiting: 'Waiting',
  'in-progress': 'In progress',
  finished: 'Finished',
};

const ICON_STYLE: Record<DolStepState, React.CSSProperties> = {
  waiting: { background: '#e5e7eb', color: '#374151' },
  'in-progress': { background: '#16a34a', color: '#fff' },
  finished: { color: '#16a34a', border: '1px solid #bbf7d0', background: 'transparent' },
};

function StepItemIcon({ state, stepNumber }: { state: DolStepState; stepNumber: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 40,
        minHeight: 40,
        maxWidth: 40,
        maxHeight: 40,
        borderRadius: 32,
        fontSize: 14,
        fontWeight: 600,
        transition: 'background-color 0.2s ease-out, color 0.2s ease-out',
        ...ICON_STYLE[state],
      }}
    >
      {state === 'finished' ? '✓' : stepNumber}
    </span>
  );
}

function StepItem(props: {
  index: number;
  title: string;
  state: DolStepState;
  layout: 'full' | 'simplify';
  current: boolean;
  onClick: () => void;
}) {
  const { title, state, layout, current, onClick } = props;
  return (
    <button
      type="button"
      aria-label={`Bước ${props.index + 1}: ${title}`}
      onClick={onClick}
      className={`step-item${layout === 'full' ? ' step-expanded' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        cursor: 'pointer',
        border: 'none',
        background: 'transparent',
        padding: '8px 12px',
        borderRadius: 12,
        opacity: layout === 'simplify' && !current ? 0.6 : 1,
        minWidth: layout === 'full' ? 220 : undefined,
        textAlign: 'left',
      }}
    >
      <StepItemIcon state={state} stepNumber={props.index + 1} />
      {layout === 'full' && (
        <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#111827' }}>{title}</span>
          <span style={{ fontSize: 12, color: '#6b7280' }}>
            {state === 'in-progress' ? STEP_DESCRIPTION[state] : STEP_DESCRIPTION[state]}
          </span>
        </span>
      )}
    </button>
  );
}

export function StepNavbar(props: {
  steps: Array<{ id: string; name: string }>;
  currentStepIndex: number;
  /** Action group bên phải (StepActionGroup — port StepActionGroup doltech). */
  stepActionContent: ReactNode;
  onClickStep: (stepIndex: number) => void;
  /** Nút × trái — quay về listing (defaultBackLink doltech). */
  onGoBack?: () => void;
}) {
  const { steps, currentStepIndex, stepActionContent, onClickStep, onGoBack } = props;
  return (
    <div
      className="navbar-data-entry-create-test-nav"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        height: 64,
        display: 'flex',
        alignItems: 'center',
        background: '#fff',
        borderBottom: '1px solid #f3f4f6',
      }}
    >
      {/* Back = × close (doltech ButtonIconPrimaryGeneral square) */}
      <div style={{ padding: '12px 8px 12px 20px' }}>
        <button
          type="button"
          aria-label="Đóng wizard"
          onClick={onGoBack}
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            border: '1px solid #e5e7eb',
            background: '#fff',
            fontSize: 16,
            cursor: 'pointer',
          }}
        >
          ✕
        </button>
      </div>
      {/* Step items — grid-auto-flow column, expand current±1 (doltech StepContainer) */}
      <div
        className="step-container"
        style={{
          display: 'grid',
          gridAutoFlow: 'column',
          gridTemplateColumns: 'max-content',
          alignItems: 'center',
          justifyContent: 'start',
          flex: 1,
          overflow: 'hidden',
        }}
      >
        {steps.map((s, i) => {
          const isCurrent = i === currentStepIndex;
          const state: DolStepState = isCurrent
            ? 'in-progress'
            : i < currentStepIndex
              ? 'finished'
              : 'waiting';
          const expanded = i >= currentStepIndex && i <= currentStepIndex + 1;
          return (
            <StepItem
              key={s.id}
              index={i}
              title={s.name}
              state={state}
              layout={expanded ? 'full' : 'simplify'}
              current={isCurrent}
              onClick={() => onClickStep(i)}
            />
          );
        })}
      </div>
      {/* Actions (StepActionGroup) */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '12px 20px' }}>
        {stepActionContent}
      </div>
    </div>
  );
}

/** StepContent — page nền gray + chừa 64px cho nav cố định (doltech Layout gray10
 * + SectionContent padding-top 64). */
export function StepContent(props: { children: ReactNode }) {
  return (
    <div style={{ background: '#f5f5f5', minHeight: '100vh', paddingTop: 64 }}>
      <Flex vertical>{props.children}</Flex>
    </div>
  );
}

/** BasicStepLayout — nội dung step: 712px giữa màn hình, margin-top 24
 * (doltech BasicStepLayout width 712 margin 24px auto 0). */
export function BasicStepLayout(props: { children: ReactNode }) {
  return (
    <div style={{ width: 712, maxWidth: '100%', margin: '24px auto 0', padding: '0 16px' }}>
      {props.children}
    </div>
  );
}
