// Wizard — config-driven shell (S3a-T3), chrome port 1:1 doltech (USER
// DIRECTIVE — mapping: docs/superpowers/evidence/s3a-t3-doltech-wizard-mapping.md):
//   NavbarDataEntryCreateTestNav → StepNavbar (fixed 64px: × close | step items
//     Waiting/In progress/Finished | StepActionGroup)
//   StepActionGroup → create mode [Create]; edit [Save][Back][Next][Finish(final)]
//   StepContent (gray) + BasicStepLayout 712px + LayoutAdminSectionCard
// Governance (MỚI — legacy author tự publish): ReviewPanel + audit chain +
// RevisionHistoryViewer, render cùng ngôn ngữ card với step bodies.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Flex } from '@wakii/ui-kit';

import type { Actor, PublishTarget, Revision } from '@wakii/fe-shared/question-editor';

import { BasicStepLayout, StepContent, StepNavbar } from './doltech/StepNavbar';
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
  /** Quay về listing (nút × — doltech defaultBackLink). */
  onExit?: () => void;
}

const STEP_LABEL: Record<string, string> = {
  basicInfo: 'Basic info',
  excelImport: 'Import',
  content: 'Tạo câu hỏi',
  selectExisting: 'Chọn câu có sẵn',
  preview: 'Preview',
  publishFor: 'Publish',
};

export function Wizard(props: WizardProps) {
  const { api, actor, resourceId, onExit } = props;
  const w = useWizard({ config: props.config, api, actor, resourceId });
  const [publishError, setPublishError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<Array<Revision<SectionDraftShape>>>([]);

  const reloadRevisions = useCallback(() => {
    if (!w.created) return;
    void api
      .listRevisions(resourceId as string)
      .then(setRevisions)
      .catch(() => undefined);
  }, [api, resourceId, w.created]);

  useEffect(() => {
    reloadRevisions();
    // refresh sau khi save hoàn tất (dirty false) hoặc step đổi
  }, [reloadRevisions, w.dirty, w.stepIdx]);

  async function handlePublish(target: PublishTarget | null) {
    setPublishError(null);
    if (!target) return; // No Publish — giữ draft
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
  const isFinal = w.stepIdx === w.steps.length - 1;
  const isCreateMode = !w.created;

  // StepActionGroup (doltech): create [Create]; edit [Save][Back][Next][Finish]
  const actionGroup = (
    <Flex gap={12} align="center">
      {isCreateMode ? (
        <Button
          type="primary"
          disabled={!w.canGoNext || w.saving}
          loading={w.saving}
          onClick={() => void w.save('create')}
        >
          Create
        </Button>
      ) : (
        <>
          <Button disabled={readOnly || !w.dirty} loading={w.saving} onClick={() => void w.save('manual')}>
            Save
          </Button>
          {w.stepIdx > 0 && (
            <Button disabled={readOnly} onClick={w.back}>
              Back
            </Button>
          )}
          {!isFinal && (
            <Button disabled={!w.canGoNext || readOnly} onClick={w.next}>
              Next
            </Button>
          )}
          {isFinal && (
            <Button
              type="primary"
              disabled={readOnly || w.status !== 'approved'}
              onClick={() => void w.save('finish')}
            >
              Finish
            </Button>
          )}
        </>
      )}
    </Flex>
  );

  return (
    <StepContent>
      <StepNavbar
        steps={w.steps.map((s) => ({ id: s, name: STEP_LABEL[s] ?? s }))}
        currentStepIndex={w.stepIdx}
        stepActionContent={actionGroup}
        onClickStep={(i) => w.goto(i)}
        onGoBack={onExit}
      />
      <BasicStepLayout>
        <Flex vertical gap={16}>
          {/* Status + runtime banners (thông tin wizard mới — ngoài chrome doltech) */}
          <Flex gap={8} align="center" wrap>
            <StatusBadge status={w.status} />
          </Flex>
          {w.dirty && !w.saving && <Alert type="info" message="Có thay đổi chưa lưu." />}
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

          {publishError && (
            <div role="alert" style={{ color: '#b91c1c', fontSize: 13, paddingBottom: 24 }}>
              {publishError}
            </div>
          )}
        </Flex>
      </BasicStepLayout>
    </StepContent>
  );
}

type SectionDraftShape = import('./wizard-api').SectionDraft;
