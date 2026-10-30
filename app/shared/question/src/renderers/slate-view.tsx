// ─────────────────────────────────────────────────────────────────────────────
// @wakii/question renderers — Slate AST walker (VIEW mode cho họ blank).
//
// "editor-kit blank plugin (view mode)" của brief: authoring là việc của
// editor-kit (S3a-T3); phía student chỉ cần render `editorValue` (z.unknown(),
// AST Slate legacy) + cắm input/option vào node blank. Legacy dùng node
// `{type:'blank-v2', id}` (libs/ui editor-save-data BlankV2) — walker nhận
// thêm shape `{blank}` / `{blankId}` (fixture mock T3/exam-api) cho chắc.
//
// Khác legacy 3 cây renderer phân kỳ: MỘT walker duy nhất — table/diagram là
// node type trong AST, không phải renderer copy.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from 'react';

/** Node AST Slate — mọi field optional vì AST là z.unknown() từ schema. */
export interface SlateNode {
  type?: string;
  text?: string;
  /** id blank (legacy blank-v2). */
  id?: string;
  /** shape fixture mock: node.blank / node.blankId trỏ blankId. */
  blank?: string;
  blankId?: string;
  /** node image. */
  src?: string;
  alt?: string;
  level?: number;
  /** node table — mảng row, mỗi row mảng cell. */
  rows?: SlateNode[][];
  header?: boolean;
  children?: SlateNode[];
  [key: string]: unknown;
}

export function asSlateNodes(value: unknown): SlateNode[] {
  if (Array.isArray(value)) return value as SlateNode[];
  if (value && typeof value === 'object') return [value as SlateNode];
  return [];
}

/** blankId của node — blank-v2 legacy (`id`), fixture mock (`blank`/`blankId`). */
export function blankIdOf(node: SlateNode): string | undefined {
  if (typeof node.blank === 'string') return node.blank;
  if (typeof node.blankId === 'string') return node.blankId;
  if (node.type === 'blank-v2' || node.type === 'blank') {
    return typeof node.id === 'string' ? node.id : undefined;
  }
  return undefined;
}

export function isBlankNode(node: SlateNode): boolean {
  return blankIdOf(node) !== undefined;
}

/** editorValue có node table không — pickRendererId dùng chọn TableCompletion. */
export function astHasTable(value: unknown): boolean {
  return asSlateNodes(value).some((node) => node.type === 'table' && Array.isArray(node.rows));
}

export interface BlankSlotProps {
  /** blankId của node blank đang render. */
  blankId: string;
}

/** renderBlank nhận blankId → trả inline control (Input/Select/chip target). */
export type RenderBlank = (props: BlankSlotProps) => ReactNode;

function renderInline(nodes: SlateNode[], renderBlank: RenderBlank, keyPrefix: string): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    const blankId = blankIdOf(node);
    if (blankId) return <span key={key}>{renderBlank({ blankId })}</span>;
    if (typeof node.text === 'string') return <span key={key}>{node.text}</span>;
    if (Array.isArray(node.children)) {
      return (
        <span key={key} style={node.type === 'code' ? { fontFamily: 'monospace' } : undefined}>
          {renderInline(node.children, renderBlank, key)}
        </span>
      );
    }
    return null;
  });
}

function renderTable(node: SlateNode, renderBlank: RenderBlank, keyPrefix: string): ReactNode {
  const rows = Array.isArray(node.rows) ? node.rows : [];
  return (
    <table
      key={keyPrefix}
      style={{
        borderCollapse: 'collapse',
        margin: '8px 0',
        width: '100%',
        maxWidth: 640,
      }}
    >
      <tbody>
        {rows.map((row, ri) => (
          <tr key={`${keyPrefix}-r${ri}`}>
            {(row ?? []).map((cell, ci) => {
              const isHead = node.header === true && ri === 0;
              return (
                <td
                  key={`${keyPrefix}-r${ri}c${ci}`}
                  style={{
                    border: '1px solid var(--wk-color-line, #d4d4d8)',
                    padding: '6px 10px',
                    fontWeight: isHead ? 600 : undefined,
                    background: isHead ? 'var(--wk-color-s2, #f4f4f5)' : undefined,
                  }}
                >
                  {renderInline(cell.children ?? [], renderBlank, `${keyPrefix}-r${ri}c${ci}`)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Render toàn bộ editorValue thành block React — blank gặp renderBlank(). */
export function renderEditorValue(value: unknown, renderBlank: RenderBlank): ReactNode {
  const nodes = asSlateNodes(value);
  if (nodes.length === 0) return null;
  return (
    <div style={{ lineHeight: 2, whiteSpace: 'pre-wrap', color: 'var(--wk-color-ink2, #3f3f46)' }}>
      {nodes.map((node, i) => {
        const key = `blk-${i}`;
        if (node.type === 'table') return renderTable(node, renderBlank, key);
        if (node.type === 'image') {
          return (
            <img
              key={key}
              src={typeof node.src === 'string' ? node.src : undefined}
              alt={typeof node.alt === 'string' ? node.alt : ''}
              style={{ maxWidth: '100%', borderRadius: 8, margin: '8px 0' }}
            />
          );
        }
        const children = Array.isArray(node.children) ? node.children : [node];
        if (node.type === 'heading') {
          return <h4 key={key} style={{ margin: '8px 0 4px' }}>{renderInline(children, renderBlank, key)}</h4>;
        }
        return <p key={key} style={{ margin: '2px 0' }}>{renderInline(children, renderBlank, key)}</p>;
      })}
    </div>
  );
}
