// ToeicDataEntryPage — entry mode "TOEIC data-entry" (port 1:1 khung điều hướng
// course-data-entry doltech apps/lms-toeic/pages): mode switch 5 mode
// (?mode=toeic-full|toeic-reading|toeic-listening|toeic-practice|toeic-mini — query
// pattern như route doltech) + view list / create / edit / preview:
//   listing.tsx  → ToeicListing (onCreateTest → create, onUpdateTest → edit,
//                  menu Preview → preview — newTabRouter doltech)
//   create.tsx   → ToeicUpsert create mode (Create → onNavigateEdit)
//   [id]/edit    → ToeicUpsert edit mode
//   [id]/preview → ToeicPreview
// API: ToeicDataApi (fixture + localStorage) — KHÔNG gọi API thật (brief).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flex, Segmented, Tag } from '@wakii/ui-kit';

import { TOEIC_MODE_CONFIG, isToeicMode } from './model';
import type { ToeicMode } from './model';
import { ToeicDataApi } from './api';
import { ToeicListing } from './listing/ToeicListing';
import { ToeicPreview } from './preview/ToeicPreview';
import { ToeicUpsert } from './upsert/ToeicUpsert';

export const TOEIC_MODE_QUERY_KEY = 'mode';

function readModeFromQuery(): ToeicMode | null {
  try {
    const value = new URLSearchParams(window.location.search).get(TOEIC_MODE_QUERY_KEY);
    return isToeicMode(value) ? value : null;
  } catch {
    return null;
  }
}

type ToeicView = { kind: 'list' } | { kind: 'create' } | { kind: 'edit'; id: string } | { kind: 'preview'; id: string };

export interface ToeicDataEntryPageProps {
  /** Override mode (story/test) — không có thì đọc ?mode=, default 'toeic-full'. */
  mode?: ToeicMode;
  api?: ToeicDataApi;
  /** Tắt sync ?mode= (embed context không sở hữu URL — mặc định bật). */
  syncQuery?: boolean;
}

export function ToeicDataEntryPage(props: ToeicDataEntryPageProps) {
  const { api = useMemo(() => new ToeicDataApi(), []), syncQuery = true } = props;
  const [mode, setMode] = useState<ToeicMode>(props.mode ?? readModeFromQuery() ?? 'toeic-full');
  const [view, setView] = useState<ToeicView>({ kind: 'list' });

  const modeConfig = TOEIC_MODE_CONFIG[mode];

  // sync ?mode= — mirror router.push query doltech (mode switch giữ URL share được)
  useEffect(() => {
    if (!syncQuery || typeof window === 'undefined' || !window.history?.replaceState) return;
    const url = new URL(window.location.href);
    url.searchParams.set(TOEIC_MODE_QUERY_KEY, mode);
    window.history.replaceState(null, '', url);
  }, [mode, syncQuery]);

  // đổi mode → về listing (mỗi mode là 1 menu listing riêng — PageLayout doltech)
  const handleModeChange = useCallback((next: string) => {
    if (isToeicMode(next)) {
      setMode(next);
      setView({ kind: 'list' });
    }
  }, []);

  // preview từ edit/create mở tab mới trong doltech — ở đây là view inline + Back về
  // đúng listing mode (preview.tsx: navigateBack → listing)
  const backToListing = useCallback(() => setView({ kind: 'list' }), []);

  const apiStable = api;

  return (
    <Flex vertical gap={12} className="wk-toeic-page">
      <Flex gap={12} align="center" wrap>
        <Segmented
          ariaLabel="TOEIC data-entry mode"
          value={mode}
          onChange={(v) => handleModeChange(String(v))}
          options={[
            { value: 'toeic-full', label: 'Full test' },
            { value: 'toeic-reading', label: 'Reading' },
            { value: 'toeic-listening', label: 'Listening' },
            { value: 'toeic-practice', label: 'Practice' },
            { value: 'toeic-mini', label: 'Mini test' },
          ]}
        />
        <Tag>{modeConfig.menuLabel} — data-entry (fixture + localStorage, không API thật)</Tag>
      </Flex>

      {view.kind === 'list' && (
        <ToeicListing
          modeConfig={modeConfig}
          api={apiStable}
          onCreateTest={() => setView({ kind: 'create' })}
          onUpdateTest={(id) => setView({ kind: 'edit', id })}
          onPreviewTest={(id) => setView({ kind: 'preview', id })}
        />
      )}

      {view.kind === 'create' && (
        <ToeicUpsert
          key={`create-${mode}`}
          modeConfig={modeConfig}
          api={apiStable}
          onBack={backToListing}
          onNavigateEdit={(id) => setView({ kind: 'edit', id })}
          onNavigatePreview={(id) => setView({ kind: 'preview', id })}
          renderPreview={(id) => <ToeicPreview api={apiStable} id={id} onBack={backToListing} />}
        />
      )}

      {view.kind === 'edit' && (
        <ToeicUpsert
          key={`edit-${view.id}`}
          modeConfig={modeConfig}
          api={apiStable}
          resourceId={view.id}
          onBack={backToListing}
          onNavigateEdit={(id) => setView({ kind: 'edit', id })}
          onNavigatePreview={(id) => setView({ kind: 'preview', id })}
          renderPreview={(id) => <ToeicPreview api={apiStable} id={id} onBack={backToListing} />}
        />
      )}

      {view.kind === 'preview' && (
        <ToeicPreview api={apiStable} id={view.id} onBack={backToListing} />
      )}
    </Flex>
  );
}
