// Wizard — config-driven shell (S3a-T3). 1 component thay ~670 cây page
// copy-paste legacy (§3.9): StepHeader steps theo config.steps + body step
// + ReviewPanel governance + RevisionHistoryViewer + footer nav có gate.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Flex, Tag } from '@wakii/ui-kit';

import type { Actor, PublishTarget, Revision } from '@wakii/fe-shared/question-editor';

import { ReviewPanel, RevisionHistoryViewer, StatusBadge } from './review';
import {
  BasicInfoStep,
  ContentStep,
  ExcelImportStep,
  PreviewStep,
  PublishForStep,
  SelectExistingStep,
} from './steps';
import type { WizardApi } from './wizard-api';
import { useWizard } from './useWizard';

export interface WizardProps {
  config: unknown;
  api: WizardApi;
  actor: Actor;
  resourceId?: string;
}

export function Wizard(props: WizardProps) {
  const { api, actor, resourceId } = props;
  const w = useWizard({ config: props.config, api, actor, resourceId });
  const [publishError, setPublishError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<Array<Revision<SectionDraftShape>>>([]);

  // reload history khi có resource + sau mỗi lần dirty đổi trạng thái (save/revert)
  const reloadRevisions = useCallback(() => {
    if (!w.created) return;
    void api
      .listRevisions(resourceId as string)
      .then(setRevisions)
      .catch(() => undefined);
  }, [api, resourceId, w.created]);

  useEffect(() => {
    reloadRevisions();
    // refresh sau khi autosave/manual save hoàn tất (dirty false) hoặc step đổi
  }, [reloadRevisions, w.dirty, w.stepIdx]);

  async function handlePublish(target: PublishTarget) {
    setPublishError(null);
    try {
      await w.publish(target);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : String(err));
    }
  }

  function body() {
    switch (w.step) {
      case 'basicInfo':
        return (
          <BasicInfoStep
            value={w.content.basicInfo}
            market={w.config.market}
            onChange={w.patchBasicInfo}
          />
        );
      case 'excelImport':
        return (
          <ExcelImportStep
            config={w.config}
            api={api}
            onImported={(questions) => {
              if (questions.length > 0) {
                w.setQuestions([...w.content.questions, ...questions]);
              }
            }}
          />
        );
      case 'content':
        return (
          <ContentStep
            config={w.config}
            content={w.content}
            onPassage={w.patchPassage}
            onQuestions={w.setQuestions}
          />
        );
      case 'selectExisting':
        return (
          <SelectExistingStep
            selected={w.content.questions}
            search={(query) => api.searchExisting(query)}
            onQuestions={w.setQuestions}
          />
        );
      case 'preview':
        return <PreviewStep content={w.content} />;
      case 'publishFor':
        return (
          <PublishForStep
            status={w.status}
            reviewMode={w.config.reviewMode ?? 'required'}
            onPublish={handlePublish}
          />
        );
      default:
        return null;
    }
  }

  const readOnly = w.lock.status === 'held-by-other' || w.lock.status === 'lost';

  return (
    <Flex vertical gap={16}>
      {/* StepHeader — clone legacy: số + nhãn + connector, không đổi semantics */}
      <Card size="small">
        <Flex gap={0} align="center" wrap>
          {w.steps.map((s, i) => {
            const state = i === w.stepIdx ? 'current' : i < w.stepIdx ? 'done' : 'todo';
            return (
              <Flex key={s} align="center">
                <button
                  type="button"
                  onClick={() => w.goto(i)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    padding: '4px 8px',
                    fontWeight: state === 'current' ? 700 : 400,
                    opacity: state === 'todo' ? 0.55 : 1,
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      fontSize: 12,
                      color: '#fff',
                      background: state === 'todo' ? 'rgba(0,0,0,0.25)' : '#2563eb',
                    }}
                  >
                    {i + 1}
                  </span>
                  {s}
                </button>
                {i < w.steps.length - 1 && <span style={{ opacity: 0.35 }}>—</span>}
              </Flex>
            );
          })}
          <Flex style={{ flex: 1 }} justify="end" align="center" gap={8}>
            <StatusBadge status={w.status} />
            {w.dirty && <Tag>chưa lưu</Tag>}
            {w.saving && <Tag>đang lưu…</Tag>}
          </Flex>
        </Flex>
      </Card>

      {/* Lock banner — "đang được sửa bởi X" (Simulation B step 4) */}
      {w.lock.status === 'held-by-other' && (
        <Alert
          type="warning"
          message={`Đang được sửa bởi ${w.lock.holder?.displayName ?? w.lock.holder?.userId ?? 'người khác'} — chế độ đọc.`}
        />
      )}
      {w.lock.status === 'lost' && (
        <Alert
          type="error"
          message="Mất lock (heartbeat fail / bị takeover) — phiên của bạn chuyển chế độ đọc."
        />
      )}
      {w.saveError && (
        <Alert type="error" message={`Lưu thất bại — nội dung VẪN GIỮ local: ${w.saveError}`} />
      )}

      {body()}

      {w.created && (
        <ReviewPanel
          actor={actor}
          status={w.status}
          audit={w.audit}
          disabled={readOnly}
          onSubmitReview={w.submitForReview}
          onApprove={w.approve}
          onReject={w.reject}
        />
      )}

      {w.created && revisions.length > 0 && (
        <RevisionHistoryViewer
          revisions={revisions}
          disabled={readOnly}
          onRevert={async (revisionId) => {
            await api.revert(resourceId as string, revisionId, actor);
            reloadRevisions();
          }}
        />
      )}

      {/* Footer nav */}
      <Card size="small">
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Button disabled={w.stepIdx === 0} onClick={w.back}>
            ← Back
          </Button>
          <Flex gap={8} align="center" wrap>
            <Button loading={w.saving} disabled={readOnly} onClick={() => void w.save('manual')}>
              Lưu
            </Button>
            <Button type="primary" disabled={!w.canGoNext || readOnly} onClick={w.next}>
              Next →
            </Button>
          </Flex>
        </Flex>
        {publishError && (
          <div role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 8 }}>
            {publishError}
          </div>
        )}
      </Card>
    </Flex>
  );
}

type SectionDraftShape = import('./wizard-api').SectionDraft;
