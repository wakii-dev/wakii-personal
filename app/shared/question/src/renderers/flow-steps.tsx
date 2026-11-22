// ─────────────────────────────────────────────────────────────────────────────
// Flow steps — layout chung FlowChart (typed) + FlowChartDragDrop (option bank).
//
// Nguồn doltech 1:1 (libs/modules/src/lib/student-do-test-questions/):
//   TestQuestionV2/FlowChartAnswerV2.tsx + FlowChartDragDropAnswerV2.tsx
//   + components/FlowChartFormSentence.tsx
//   + @doltech/utils/lib/sentence.getSingleOrDoubleSentences
//   + custom-icon IconSystemV2FlowChartArrow{,Down1,Down2} (path gốc giữ nguyên)
//
// Cấu trúc step trong editorValue (S5/S6 editorValue là z.unknown() → AST tự
// do qua parseQuestion): node `{type:'flow-heading'}` (heading giữa) + node
// `{type:'flow-step', title?, doubleBranchIndex?, children:[paragraph…]}`.
// AST không có flow-step (payload V1 phẳng) → mỗi paragraph 1 STEP, không heading.
// ─────────────────────────────────────────────────────────────────────────────
import type { ReactNode } from 'react';
import { colorsV2 } from '../../../dol-theme';

import type { SlateNode } from './slate-view';

export interface FlowStep {
  /** key ổn định cho React (index hoặc id node). */
  id: string;
  title?: string;
  doubleBranchIndex?: number;
  /** children paragraph — render qua renderEditorValue từng step. */
  children: SlateNode[];
}

export interface FlowDoc {
  heading?: string;
  steps: FlowStep[];
}

/** Đọc editorValue → FlowDoc — quy ước flow-heading/flow-step, fallback V1. */
export function parseFlowDoc(editorValue: unknown): FlowDoc {
  const nodes = Array.isArray(editorValue)
    ? (editorValue as SlateNode[])
    : editorValue && typeof editorValue === 'object'
      ? [editorValue as SlateNode]
      : [];
  const headingNode = nodes.find((n) => n.type === 'flow-heading');
  const heading = firstTextOf(headingNode?.children ?? []);
  const stepNodes = nodes.filter((n) => n.type === 'flow-step');
  if (stepNodes.length > 0) {
    return {
      heading: heading || undefined,
      steps: stepNodes.map((n, i) => ({
        id: typeof n.id === 'string' ? n.id : `step-${i}`,
        title: typeof n.title === 'string' ? n.title : undefined,
        doubleBranchIndex: typeof n.doubleBranchIndex === 'number' ? n.doubleBranchIndex : undefined,
        children: Array.isArray(n.children) ? n.children : [],
      })),
    };
  }
  // Fallback V1 (FlowChartAnswer.tsx): mỗi paragraph là 1 sentence tuần tự.
  const paragraphs = nodes.filter((n) => n.type !== 'flow-heading');
  return {
    heading: heading || undefined,
    steps: paragraphs.map((n, i) => ({
      id: `step-${i}`,
      children: [n],
    })),
  };
}

function firstTextOf(nodes: SlateNode[]): string {
  return nodes
    .map((n) => (typeof n.text === 'string' ? n.text : Array.isArray(n.children) ? firstTextOf(n.children) : ''))
    .join('');
}

/**
 * getSingleOrDoubleSentences (doltech sentence.ts): group các step — những step
 * có doubleBranchIndex ghép cặp 2 (cùng giá trị) thành group đôi, còn lại group
 * đơn, giữ thứ tự xuất hiện.
 */
export function groupFlowSteps(steps: FlowStep[]): FlowStep[][] {
  const used = new Set<string | number>();
  const result: FlowStep[][] = [];
  for (const step of steps) {
    if (typeof step.doubleBranchIndex === 'number' && Number.isFinite(step.doubleBranchIndex)) {
      if (used.has(step.doubleBranchIndex)) continue;
      const pair = steps.filter((s) => s.doubleBranchIndex === step.doubleBranchIndex);
      result.push(pair);
      used.add(step.doubleBranchIndex);
    } else {
      result.push([step]);
    }
  }
  return result;
}

// ── Arrows — path SVG gốc custom-icon doltech ────────────────────────────────

/** IconSystemV2FlowChartArrow (16×18) — mũi tên xuống đơn, currentColor. */
export function FlowArrowDown({ color = colorsV2.neutral60 }: { color?: string }) {
  return (
    <svg aria-hidden="true" width={16} height={18} viewBox="0 0 16 18" style={{ display: 'block' }}>
      <path
        d="M9 1C9 0.447715 8.55228 0 8 0C7.44772 0 7 0.447715 7 1H9ZM7.29289 17.7071C7.68342 18.0976 8.31658 18.0976 8.70711 17.7071L15.0711 11.3431C15.4616 10.9526 15.4616 10.3195 15.0711 9.92893C14.6805 9.53841 14.0474 9.53841 13.6569 9.92893L8 15.5858L2.34315 9.92893C1.95262 9.53841 1.31946 9.53841 0.928932 9.92893C0.538408 10.3195 0.538408 10.9526 0.928932 11.3431L7.29289 17.7071ZM8 1H7V17H8H9V1H8Z"
        fill={color}
      />
    </svg>
  );
}

/** IconSystemV2FlowChartArrowDown1 (282×40) — 2 nhánh mới về 1 (merge). */
export function FlowArrowMerge() {
  return (
    <svg aria-hidden="true" width={282} height={40} viewBox="0 0 282 40" style={{ display: 'block', maxWidth: '100%' }}>
      <path
        d="M2 6C2 5.44772 1.55228 5 1 5C0.447715 5 0 5.44772 0 6H2ZM140.293 34.7071C140.683 35.0976 141.317 35.0976 141.707 34.7071L148.071 28.3431C148.462 27.9526 148.462 27.3195 148.071 26.9289C147.681 26.5384 147.047 26.5384 146.657 26.9289L141 32.5858L135.343 26.9289C134.953 26.5384 134.319 26.5384 133.929 26.9289C133.538 27.3195 133.538 27.9526 133.929 28.3431L140.293 34.7071ZM1 6H0V7.20755H1H2V6H1ZM9 15.2075V16.2075H133V15.2075V14.2075H9V15.2075ZM141 23.2075H140V34H141H142V23.2075H141ZM133 15.2075V16.2075C136.866 16.2075 140 19.3416 140 23.2075H141H142C142 18.237 137.971 14.2075 133 14.2075V15.2075ZM1 7.20755H0C0 12.1781 4.02944 16.2075 9 16.2075V15.2075V14.2075C5.13401 14.2075 2 11.0735 2 7.20755H1Z"
        fill="#B8C1CC"
      />
      <path
        d="M280 6C280 5.44772 280.448 5 281 5C281.552 5 282 5.44772 282 6H280ZM141.707 34.7071C141.317 35.0976 140.683 35.0976 140.293 34.7071L133.929 28.3431C133.538 27.9526 133.538 27.3195 133.929 26.9289C134.319 26.5384 134.953 26.5384 135.343 26.9289L141 32.5858L146.657 26.9289C147.047 26.5384 147.681 26.5384 148.071 26.9289C148.462 27.3195 148.462 27.9526 148.071 28.3431L141.707 34.7071ZM281 6H282V7.20755H281H280V6H281ZM273 15.2075V16.2075H149V15.2075V14.2075H273V15.2075ZM141 23.2075H142V34H141H140V23.2075H141ZM149 15.2075V16.2075C145.134 16.2075 142 19.3416 142 23.2075H141H140C140 18.237 144.029 14.2075 149 14.2075V15.2075ZM281 7.20755H282C282 12.1781 277.971 16.2075 273 16.2075V15.2075V14.2075C276.866 14.2075 280 11.0735 280 7.20755H281Z"
        fill="#B8C1CC"
      />
    </svg>
  );
}

/** IconSystemV2FlowChartArrowDown2 (296×40) — 1 tách thành 2 nhánh (split). */
export function FlowArrowSplit() {
  return (
    <svg aria-hidden="true" width={296} height={40} viewBox="0 0 296 40" style={{ display: 'block', maxWidth: '100%' }}>
      <path
        d="M147 6C147 5.44772 147.448 5 148 5C148.552 5 149 5.44772 149 6H147ZM8.70711 34.7071C8.31657 35.0976 7.68341 35.0976 7.29289 34.7071L0.928925 28.3431C0.538406 27.9526 0.538406 27.3195 0.928925 26.9289C1.31946 26.5384 1.95262 26.5384 2.34314 26.9289L8 32.5858L13.6568 26.9289C14.0474 26.5384 14.6805 26.5384 15.0711 26.9289C15.4616 27.3195 15.4616 27.9526 15.0711 28.3431L8.70711 34.7071ZM148 6H149V7.20755H148H147V6H148ZM140 15.2075V16.2075H16V15.2075V14.2075H140V15.2075ZM8 23.2075H9V34H8H7V23.2075H8ZM16 15.2075V16.2075C12.134 16.2075 9 19.3416 9 23.2075H8H7C7 18.237 11.0294 14.2075 16 14.2075V15.2075ZM148 7.20755H149C149 12.1781 144.971 16.2075 140 16.2075V15.2075V14.2075C143.866 14.2075 147 11.0735 147 7.20755H148Z"
        fill="#B8C1CC"
      />
      <path
        d="M149 6C149 5.44772 148.552 5 148 5C147.448 5 147 5.44772 147 6H149ZM287.293 34.7071C287.683 35.0976 288.317 35.0976 288.707 34.7071L295.071 28.3431C295.462 27.9526 295.462 27.3195 295.071 26.9289C294.681 26.5384 294.047 26.5384 293.657 26.9289L288 32.5858L282.343 26.9289C281.953 26.5384 281.319 26.5384 280.929 26.9289C280.538 27.3195 280.538 27.9526 280.929 28.3431L287.293 34.7071ZM148 6H147V7.20755H148H149V6H148ZM156 15.2075V16.2075H280V15.2075V14.2075H156V15.2075ZM288 23.2075H287V34H288H289V23.2075H288ZM280 15.2075V16.2075C283.866 16.2075 287 19.3416 287 23.2075H288H289C289 18.237 284.971 14.2075 280 14.2075V15.2075ZM148 7.20755H147C147 12.1781 151.029 16.2075 156 16.2075V15.2075V14.2075C152.134 14.2075 149 11.0735 149 7.20755H148Z"
        fill="#B8C1CC"
      />
    </svg>
  );
}

/** Icon wrapper — doltech `Icon` styled: grid justify-center padding 12px 0. */
export function FlowArrowRow({ children }: { children: ReactNode }) {
  return <div style={{ display: 'grid', justifyItems: 'center', padding: '12px 0' }}>{children}</div>;
}

/**
 * FlowChartFormSentence — doltech: card STEP padding 12px 16px, margin auto,
 * radius 16, min-height 80, width 100% (≥1024: 460px — typed flowchart);
 * title semi-bold 14/20 neutralPrimary (default `STEP ${sIndex + 1}`).
 */
export function FlowStepCard({
  title,
  children,
  maxWidth = 460,
}: {
  title: string;
  children: ReactNode;
  /** typed flowchart 460px; drag-drop double-branch 293px. */
  maxWidth?: number;
}) {
  return (
    <div
      className="sentence-item"
      style={{
        padding: '12px 16px',
        margin: '0 auto',
        borderRadius: 16,
        width: '100%',
        maxWidth,
        minHeight: 80,
        height: '100%',
        background: colorsV2.white100,
        display: 'grid',
        gap: 4,
        justifyItems: 'stretch',
        alignContent: 'start',
      }}
    >
      <span style={{ fontSize: 14, lineHeight: '20px', fontWeight: 600, color: colorsV2.neutralPrimary }}>
        {title}
      </span>
      <div>{children}</div>
    </div>
  );
}
