// ToeicUpsert — port 1:1 chrome + luồng create/edit doltech data-entry TOEIC:
//   UpsertFullTestToeic/UpsertListeningFullToeic/UpsertReadingFullToeic:
//     StepHeader 3 bước [Basic info → Select part → Publish for] + StepActionGroup
//     (create [Create]; edit [Save][Back][Next][Finish(final)=publish]).
//   BasicInfo  = FormGroupBasicInfoFullTestToeic (Test name/Level/Exam source/Type
//                disabled/Cover) + part/directions cho skill-practice
//                (FormGroupBasicInfoListeningToeic).
//   SelectPart = FormGroupFullAllTestToeic (2 section Listening/Reading full test,
//                modal "Chọn Listening/Reading TOEIC", nút "Select test") /
//                FormGroupFullListeningToeic (Part 1-4, nút "Select part") /
//                FormGroupFullReadingToeic (Part 5-7).
//   PublishFor = ContentSectionBodyPublishFor ("No Publish"/"For All") + recap
//                Basic info read-only (PublishForFullTestStepToeic).
// Practice/mini (6 bước doltech toeicListeningSteps): Basic info + Publish for chạy
// thật; Transcript/Upload/Create question là KHUNG (gap editor/audio — báo cáo).
// Chrome tái dùng StepNavbar/StepContent/BasicStepLayout đã port trong remote.
import { useMemo, useState } from 'react';
import { Alert, Button, Flex, Input, Select, Tag, Textarea } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

import {
  PublishedForTypeEnum,
  ToeicListeningPartTypeEnum,
  ToeicPartContent,
  ToeicReadingPartTypeEnum,
} from '../constants';
import type { ToeicPartTypeEnum } from '../constants';
import type { ToeicModeConfig, ToeicTestRecord } from '../model';
import { getToeicTestByOrder } from '../model';
import type { ToeicDataApi } from '../api';
import { BasicStepLayout, StepContent, StepNavbar } from '../../wizard/doltech/StepNavbar';

const css = `
.wk-toeic-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 24px;
}
.wk-toeic-form__row2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
  align-items: flex-start;
}
.wk-toeic-field { display: grid; row-gap: 8px; }
.wk-toeic-field__label { font-size: 14px; font-weight: 600; color: ${colorsV2.gray180}; }
.wk-toeic-field__label--req::after { content: ' *'; color: ${colorsV2.red140}; }
.wk-toeic-section-card {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.gray20};
  border-radius: 12px;
  overflow: hidden;
}
.wk-toeic-section-card__header {
  padding: 16px 24px;
  font-size: 16px;
  font-weight: 600;
  color: ${colorsV2.gray180};
  border-bottom: 1px solid ${colorsV2.gray20};
}
.wk-toeic-section-card__body { padding: 24px; display: grid; row-gap: 16px; }
.wk-toeic-picker { display: grid; row-gap: 8px; }
.wk-toeic-picker__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid ${colorsV2.gray20};
  border-radius: 8px;
  padding: 12px 16px;
  background-color: ${colorsV2.white100};
}
.wk-toeic-picker__option--selected { border-color: ${colorsV2.primary100}; }
.wk-toeic-picker__name { font-size: 14px; color: ${colorsV2.gray180}; font-weight: 500; }
.wk-toeic-picker__sub { font-size: 12px; color: ${colorsV2.gray120}; }
.wk-toeic-publishfor { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 12px; }
.wk-toeic-publishfor__pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid ${colorsV2.gray20};
  border-radius: 24px;
  padding: 10px 20px;
  background-color: ${colorsV2.white100};
  font-size: 14px;
  color: ${colorsV2.gray180};
  cursor: pointer;
}
.wk-toeic-publishfor__pill--selected {
  border-color: ${colorsV2.primary100};
  color: ${colorsV2.primary140};
  background-color: ${colorsV2.primary10};
}
.wk-toeic-frame {
  border: 1px dashed ${colorsV2.gray40};
  border-radius: 12px;
  padding: 24px;
  color: ${colorsV2.gray120};
  font-size: 14px;
  background-color: ${colorsV2.white100};
}
`;

interface BasicInfoState {
  testName: string;
  levelCode: string | null;
  examSource: string | null;
  cover: string;
  partType: ToeicPartTypeEnum | null;
  directions: string;
}

const EMPTY_BASIC: BasicInfoState = {
  testName: '',
  levelCode: null,
  examSource: null,
  cover: '',
  partType: null,
  directions: '',
};

/** doltech SectionSelectModule — card section của step Select part. */
function SectionSelectModule(props: { title: string; children: React.ReactNode }) {
  return (
    <div className="wk-toeic-section-card">
      <div className="wk-toeic-section-card__header">{props.title}</div>
      <div className="wk-toeic-section-card__body">{props.children}</div>
    </div>
  );
}

/** Modal-lite chọn đề (SelectModuleTestButtonToeic + ListeningFullModalTable doltech). */
function SelectTestPicker(props: {
  title: string;
  buttonName: string;
  options: ToeicTestRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onPreview: (id: string) => void;
}) {
  const { title, buttonName, options, selectedId, onSelect, onPreview } = props;
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === selectedId) ?? null;
  return (
    <div className="wk-toeic-picker">
      <Flex gap={12} align="center" wrap>
        <Button onClick={() => setOpen(!open)} aria-expanded={open}>
          {buttonName}
        </Button>
        {selected ? (
          <span className="wk-toeic-picker__option wk-toeic-picker__option--selected" style={{ flex: 1 }}>
            <span>
              <span className="wk-toeic-picker__name">{selected.testName}</span>{' '}
              <span className="wk-toeic-picker__sub">
                {selected.testId} • {selected.totalQuestion} câu
              </span>
            </span>
            <Button type="text" onClick={() => onPreview(selected.id)}>
              Preview
            </Button>
          </span>
        ) : (
          <span className="wk-toeic-picker__sub">Chưa chọn</span>
        )}
      </Flex>
      {open && (
        <div role="dialog" aria-label={title} className="wk-toeic-picker__list">
          {options.map((option) => (
            <div
              key={option.id}
              className={`wk-toeic-picker__option${option.id === selectedId ? ' wk-toeic-picker__option--selected' : ''}`}
            >
              <span>
                <span className="wk-toeic-picker__name">{option.testName}</span>{' '}
                <span className="wk-toeic-picker__sub">
                  {option.testId} • {option.totalQuestion} câu
                </span>
              </span>
              <Button
                type="primary"
                size="small"
                onClick={() => {
                  onSelect(option.id);
                  setOpen(false);
                }}
              >
                Select
              </Button>
            </div>
          ))}
          {options.length === 0 && <span className="wk-toeic-picker__sub">Không có đề khả dụng.</span>}
        </div>
      )}
    </div>
  );
}

/** Step Select part — switch theo typeId (1:1 SelectPartFullListeningStepToeic). */
function SelectPartStep(props: {
  modeConfig: ToeicModeConfig;
  api: ToeicDataApi;
  basicInfo: BasicInfoState;
  contentIds: Array<string | null>;
  onChange: (contentIds: Array<string | null>) => void;
  onPreview: (id: string) => void;
}) {
  const { modeConfig, api, contentIds, onChange, onPreview } = props;
  const { typeId } = modeConfig;

  if (typeId === 'FULL_TEST') {
    // FormGroupFullAllTestToeic — 2 section: Listening full test + Reading full test
    return (
      <div className="wk-toeic-form">
        <SectionSelectModule title="Listening full test">
          <SelectTestPicker
            title="Chọn Listening TOEIC"
            buttonName="Select test"
            options={api.listSelectable({ testType: 'FULL_LISTENING' })}
            selectedId={getToeicTestByOrder(contentIds, 1)}
            onSelect={(id) => onChange([id, contentIds[1] ?? null])}
            onPreview={onPreview}
          />
        </SectionSelectModule>
        <SectionSelectModule title="Reading full test">
          <SelectTestPicker
            title="Chọn Reading TOEIC"
            buttonName="Select test"
            options={api.listSelectable({ testType: 'FULL_READING' })}
            selectedId={getToeicTestByOrder(contentIds, 2)}
            onSelect={(id) => onChange([contentIds[0] ?? null, id])}
            onPreview={onPreview}
          />
        </SectionSelectModule>
      </div>
    );
  }

  if (typeId === 'FULL_LISTENING') {
    // FormGroupFullListeningToeic — Part 1..4, modal "Chọn Listening TOEIC", nút "Select part"
    const parts = [
      { title: 'Part 1', partType: ToeicListeningPartTypeEnum.PART_1 },
      { title: 'Part 2', partType: ToeicListeningPartTypeEnum.PART_2 },
      { title: 'Part 3', partType: ToeicListeningPartTypeEnum.PART_3 },
      { title: 'Part 4', partType: ToeicListeningPartTypeEnum.PART_4 },
    ];
    return (
      <div className="wk-toeic-form">
        {parts.map((part, idx) => (
          <SectionSelectModule key={part.partType} title={part.title}>
            <SelectTestPicker
              title="Chọn Listening TOEIC"
              buttonName="Select part"
              options={api.listSelectable({ testType: 'LISTENING', partType: part.partType })}
              selectedId={getToeicTestByOrder(contentIds, idx + 1)}
              onSelect={(id) => {
                const next = [...contentIds];
                next[idx] = id;
                onChange(next);
              }}
              onPreview={onPreview}
            />
          </SectionSelectModule>
        ))}
      </div>
    );
  }

  // FULL_READING — FormGroupFullReadingToeic: Part 5/6/7, modal "Chọn Reading TOEIC"
  const parts = [
    { title: 'Part 5', partType: ToeicReadingPartTypeEnum.PART_5 },
    { title: 'Part 6', partType: ToeicReadingPartTypeEnum.PART_6 },
    { title: 'Part 7', partType: ToeicReadingPartTypeEnum.PART_7 },
  ];
  return (
    <div className="wk-toeic-form">
      {parts.map((part, idx) => (
        <SectionSelectModule key={part.partType} title={part.title}>
          <SelectTestPicker
            title="Chọn Reading TOEIC"
            buttonName="Select part"
            options={api.listSelectable({ testType: 'READING', partType: part.partType })}
            selectedId={getToeicTestByOrder(contentIds, idx + 1)}
            onSelect={(id) => {
              const next = [...contentIds];
              next[idx] = id;
              onChange(next);
            }}
            onPreview={onPreview}
          />
        </SectionSelectModule>
      ))}
    </div>
  );
}

/** FormGroupBasicInfo (full-test + listening variant) — labels 1:1 doltech form-items. */
function BasicInfoFields(props: {
  modeConfig: ToeicModeConfig;
  value: BasicInfoState;
  onChange: (next: BasicInfoState) => void;
  isReadOnly?: boolean;
}) {
  const { modeConfig, value, onChange, isReadOnly } = props;
  const isSkillPractice = modeConfig.steps.length > 3;
  const partOptions =
    modeConfig.typeId === 'READING'
      ? [ToeicReadingPartTypeEnum.PART_5, ToeicReadingPartTypeEnum.PART_6, ToeicReadingPartTypeEnum.PART_7]
      : [
          ToeicListeningPartTypeEnum.PART_1,
          ToeicListeningPartTypeEnum.PART_2,
          ToeicListeningPartTypeEnum.PART_3,
          ToeicListeningPartTypeEnum.PART_4,
          ToeicReadingPartTypeEnum.PART_5,
          ToeicReadingPartTypeEnum.PART_6,
          ToeicReadingPartTypeEnum.PART_7,
        ];
  return (
    <div className="wk-toeic-form">
      <div className="wk-toeic-field">
        <label className="wk-toeic-field__label wk-toeic-field__label--req" htmlFor="wk-toeic-test-name">
          Test name
        </label>
        <Input
          id="wk-toeic-test-name"
          placeholder={modeConfig.testNamePlaceholder}
          value={value.testName}
          disabled={isReadOnly}
          onChange={(event) => onChange({ ...value, testName: event.target.value })}
        />
      </div>
      <div className="wk-toeic-form__row2">
        <div className="wk-toeic-field">
          <span className="wk-toeic-field__label wk-toeic-field__label--req" id="wk-toeic-level-label">
            Level
          </span>
          <Select
            ariaLabel="Level"
            placeholder="Select"
            value={value.levelCode ?? undefined}
            disabled={isReadOnly}
            options={[
              { value: 'TOEIC_350', label: '350' },
              { value: 'TOEIC_550', label: '550' },
              { value: 'TOEIC_750', label: '750' },
            ]}
            onChange={(v) => onChange({ ...value, levelCode: v as string })}
          />
        </div>
        {isSkillPractice ? (
          <div className="wk-toeic-field">
            <span className="wk-toeic-field__label wk-toeic-field__label--req" id="wk-toeic-part-label">
              Part
            </span>
            <Select
              ariaLabel="Part"
              placeholder="Select"
              value={value.partType ?? undefined}
              disabled={isReadOnly}
              options={partOptions.map((p) => ({ value: p, label: ToeicPartContent[p] }))}
              onChange={(v) => onChange({ ...value, partType: v as ToeicPartTypeEnum })}
            />
          </div>
        ) : null}
      </div>
      <div className="wk-toeic-field">
        <span className="wk-toeic-field__label wk-toeic-field__label--req" id="wk-toeic-source-label">
          Exam source
        </span>
        <Select
          ariaLabel="Exam source"
          placeholder="Select"
          value={value.examSource ?? undefined}
          disabled={isReadOnly}
          options={[
            { value: 'ETS', label: 'ETS' },
            { value: 'HACKER', label: 'Hacker' },
            { value: 'TOEIC_950', label: '950 TOEIC' },
            { value: 'NEW_ECONOMY', label: 'New Economy' },
            { value: 'YBM', label: 'YBM' },
            { value: 'LONGMAN', label: 'Longman' },
            { value: 'SPARTA_TOEIC', label: 'Sparta TOEIC' },
            { value: 'TOEIC_10_DAYS', label: '10 days TOEIC' },
            { value: 'ETS_850', label: '850 ETS' },
          ]}
          onChange={(v) => onChange({ ...value, examSource: v as string })}
        />
      </div>
      <div className="wk-toeic-field">
        <span className="wk-toeic-field__label wk-toeic-field__label--req" id="wk-toeic-type-label">
          Type
        </span>
        <Input value={modeConfig.typeLabel} disabled aria-labelledby="wk-toeic-type-label" readOnly />
      </div>
      <div className="wk-toeic-field">
        <label className="wk-toeic-field__label" htmlFor="wk-toeic-cover">
          Cover
        </label>
        <Input
          id="wk-toeic-cover"
          placeholder="Cover image URL"
          value={value.cover}
          disabled={isReadOnly}
          onChange={(event) => onChange({ ...value, cover: event.target.value })}
        />
      </div>
      {isSkillPractice && (
        <div className="wk-toeic-field">
          <label className="wk-toeic-field__label" htmlFor="wk-toeic-directions">
            Directions
          </label>
          <Textarea
            id="wk-toeic-directions"
            rows={3}
            value={value.directions}
            disabled={isReadOnly}
            onChange={(event) => onChange({ ...value, directions: event.target.value })}
          />
        </div>
      )}
    </div>
  );
}

/** ContentSectionBodyPublishFor — 2 pill "No Publish" / "For All". */
function PublishForPills(props: {
  selectedKey: string | null;
  onSelect: (key: PublishedForTypeEnum) => void;
}) {
  const { selectedKey, onSelect } = props;
  return (
    <div className="wk-toeic-publishfor">
      <button
        type="button"
        className={`wk-toeic-publishfor__pill${selectedKey === PublishedForTypeEnum.NOBODY ? ' wk-toeic-publishfor__pill--selected' : ''}`}
        aria-pressed={selectedKey === PublishedForTypeEnum.NOBODY}
        onClick={() => onSelect(PublishedForTypeEnum.NOBODY)}
      >
        No Publish
      </button>
      <button
        type="button"
        className={`wk-toeic-publishfor__pill${selectedKey === PublishedForTypeEnum.FOR_ALL ? ' wk-toeic-publishfor__pill--selected' : ''}`}
        aria-pressed={selectedKey === PublishedForTypeEnum.FOR_ALL}
        onClick={() => onSelect(PublishedForTypeEnum.FOR_ALL)}
      >
        For All
      </button>
    </div>
  );
}

export interface ToeicUpsertProps {
  modeConfig: ToeicModeConfig;
  api: ToeicDataApi;
  /** Có id = edit mode — load đề; không = create mode. */
  resourceId?: string;
  onBack: () => void;
  /** create → xong thì chuyển edit (doltech navigateEditPath replace shallow). */
  onNavigateEdit: (id: string) => void;
  onNavigatePreview: (id: string) => void;
  /** Render preview inline (practice step Preview — PreviewStepToeic). */
  renderPreview?: (id: string) => React.ReactNode;
}

export function ToeicUpsert(props: ToeicUpsertProps) {
  const { modeConfig, api, resourceId, onBack, onNavigateEdit, onNavigatePreview, renderPreview } = props;
  const isEdit = Boolean(resourceId);
  const existing = useMemo(
    () => (resourceId ? api.getDetail(resourceId) : null),
    [api, resourceId],
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [basicInfo, setBasicInfo] = useState<BasicInfoState>(
    existing
      ? {
          testName: existing.testName,
          levelCode: existing.levelCode ?? null,
          examSource: existing.examSource ?? null,
          cover: existing.cover ?? '',
          partType: existing.partType ?? null,
          directions: existing.directions ?? '',
        }
      : EMPTY_BASIC,
  );
  const [contentIds, setContentIds] = useState<Array<string | null>>(
    existing?.contentIds ?? Array.from({ length: modeConfig.totalTest }, () => null),
  );
  const [publishFor, setPublishFor] = useState<string | null>(existing?.publishFor ?? null);
  const [savedId, setSavedId] = useState<string | null>(resourceId ?? null);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  const steps = modeConfig.steps;
  const isFinal = stepIdx === steps.length - 1;
  const isSkillPractice = steps.length > 3;

  /** saveStep theo step hiện tại — mirror saveStep từng step doltech. */
  async function saveStep(): Promise<string | null> {
    const id = savedId;
    if (!id) return null;
    const stepName = steps[stepIdx];
    if (stepName === 'Basic info') {
      api.updateBasicInfo(id, {
        testName: basicInfo.testName,
        levelCode: basicInfo.levelCode ?? undefined,
        examSource: basicInfo.examSource ?? undefined,
        cover: basicInfo.cover || undefined,
        partType: basicInfo.partType,
        directions: basicInfo.directions || undefined,
      });
    } else if (stepName === 'Select part') {
      api.updateContent(id, contentIds);
    } else if (stepName === 'Publish for') {
      api.updatePublishFor(id, publishFor as never);
    } else {
      // Transcript / Upload list question / Create question — khung gap, không lưu gì thêm
    }
    return id;
  }

  const basicValid = basicInfo.testName.trim().length > 0;

  /** StepActionGroup doltech — create [Create]; edit [Save][Back][Next][Finish]. */
  const actionGroup = (
    <Flex gap={12} align="center">
      {isEdit ? (
        <>
          <Button
            disabled={!basicValid}
            onClick={() => {
              void saveStep().then(() => setSaveNote('Đã lưu thay đổi.'));
            }}
          >
            Save
          </Button>
          {stepIdx > 0 && <Button onClick={() => setStepIdx(stepIdx - 1)}>Back</Button>}
          {!isFinal && (
            <Button
              disabled={!basicValid}
              onClick={() => {
                void saveStep().then(() => {
                  setSaveNote(null);
                  setStepIdx(stepIdx + 1);
                });
              }}
            >
              Next
            </Button>
          )}
          {isFinal && (
            <Button
              type="primary"
              disabled={publishFor === null}
              onClick={() => {
                const id = savedId;
                if (!id) return;
                api.updatePublishFor(id, publishFor as never);
                api.publishTest(id);
                setSaveNote('Publish test success');
              }}
            >
              Finish
            </Button>
          )}
        </>
      ) : (
        <Button
          type="primary"
          disabled={!basicValid}
          onClick={() => {
            const { id } = api.create({
              testName: basicInfo.testName,
              testType: modeConfig.typeId,
              levelCode: basicInfo.levelCode ?? undefined,
              examSource: basicInfo.examSource ?? undefined,
              cover: basicInfo.cover || undefined,
              typeLabel: modeConfig.typeLabel,
              partType: basicInfo.partType,
              directions: basicInfo.directions || undefined,
              mini: modeConfig.mini,
              totalQuestion: 0,
              testDuration: 0,
            });
            setSavedId(id);
            onNavigateEdit(id);
          }}
        >
          Create
        </Button>
      )}
    </Flex>
  );

  function body() {
    const stepName = steps[stepIdx];
    switch (stepName) {
      case 'Basic info':
        return <BasicInfoFields modeConfig={modeConfig} value={basicInfo} onChange={setBasicInfo} />;
      case 'Select part':
        return (
          <SelectPartStep
            modeConfig={modeConfig}
            api={api}
            basicInfo={basicInfo}
            contentIds={contentIds}
            onChange={setContentIds}
            onPreview={onNavigatePreview}
          />
        );
      case 'Transcript':
        return (
          <div className="wk-toeic-frame" data-gap="transcript">
            <strong>Transcript</strong>
            <p>
              Khung port — editor transcript + audio upload (UploadToeicAudioFile /
              FormGroupTranscriptListeningToeic doltech) chưa port trong run này (gap).
            </p>
          </div>
        );
      case 'Upload list question':
        return (
          <div className="wk-toeic-frame" data-gap="import">
            <strong>Upload list question</strong>
            <p>
              Khung port — Excel/CSV import (ImportListeningStepToeic / ImportReadingStepToeic
              doltech) chưa port trong run này (gap).
            </p>
          </div>
        );
      case 'Create question':
        return (
          <div className="wk-toeic-frame" data-gap="create-question">
            <strong>Create question</strong>
            <p>
              Khung port — editor câu hỏi part-by-part (CreateQuestionListeningStepToeic /
              CreateQuestionReadingStepToeic doltech) chưa port trong run này (gap).
            </p>
          </div>
        );
      case 'Preview':
        return renderPreview ? (
          renderPreview(savedId ?? '')
        ) : (
          <div className="wk-toeic-frame" data-gap="preview">Preview cần id đề đã lưu.</div>
        );
      case 'Publish for':
        return (
          <div className="wk-toeic-form">
            <div className="wk-toeic-section-card">
              <div className="wk-toeic-section-card__header">Publish for</div>
              <div className="wk-toeic-section-card__body">
                <PublishForPills selectedKey={publishFor} onSelect={setPublishFor} />
              </div>
            </div>
            <div className="wk-toeic-section-card">
              <div className="wk-toeic-section-card__header">Basic info</div>
              <div className="wk-toeic-section-card__body">
                <BasicInfoFields modeConfig={modeConfig} value={basicInfo} onChange={setBasicInfo} isReadOnly />
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  }

  return (
    <StepContent>
      <style>{css}</style>
      <StepNavbar
        steps={steps.map((name, i) => ({ id: `step-${i}`, name }))}
        currentStepIndex={stepIdx}
        stepActionContent={actionGroup}
        onClickStep={(i) => setStepIdx(i)}
        onGoBack={onBack}
      />
      <BasicStepLayout>
        <Flex vertical gap={16}>
          {!isEdit && <Tag>create mode — [Create] → chuyển edit (navigateEditPath doltech)</Tag>}
          {isSkillPractice && (
            <Alert
              type="info"
              message="Practice/mini: bước Transcript / Upload list question / Create question là khung (gap editor)."
            />
          )}
          {saveNote && <Alert type="success" message={saveNote} />}
          {isEdit && !basicValid && <Alert type="error" message="Test name là bắt buộc." />}
          {body()}
        </Flex>
      </BasicStepLayout>
    </StepContent>
  );
}
