// ToeicPreview — port 1:1 chrome preview doltech data-entry (PreviewToeicFullTest +
// PreviewHeaderContent + PreviewListeningFullTest/PreviewReadingFullTest skeleton):
//   Header: title (loại preview) + testName + skill switch Listening • Reading
//           (FULL_TEST — dot active blue100) — PreviewHeaderContent.
//   Body:   part tabs (partInfos) + question groups: passage (template MAIL header
//           to/from/date) + audio script (transcript) + questions render options;
//           điều hướng câu Back/Next (getTOEICBottomQuestionTitleBack/Next).
// Đề đọc từ api (fixture/localStorage) — read-only, KHÔNG gửi đáp án.
import { useMemo, useState } from 'react';
import { Button, Flex, Tag } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

import type { ToeicTestRecord } from '../model';
import type { ToeicDataApi } from '../api';

const css = `
.wk-toeic-preview {
  background-color: ${colorsV2.white100};
  border: 1px solid ${colorsV2.gray20};
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.wk-toeic-preview__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 24px;
  border-bottom: 1px solid ${colorsV2.gray20};
  background-color: ${colorsV2.white100};
}
.wk-toeic-preview__title { font-weight: 700; font-size: 16px; color: ${colorsV2.black100}; }
.wk-toeic-preview__testname { font-size: 14px; color: ${colorsV2.black80}; }
.wk-toeic-preview__skills { display: flex; align-items: center; gap: 16px; }
.wk-toeic-preview__skill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  font-size: 16px;
  color: ${colorsV2.black60};
  cursor: pointer;
  padding: 0;
}
.wk-toeic-preview__skill--active { color: ${colorsV2.black100}; font-weight: 600; }
.wk-toeic-preview__skill-dot { width: 6px; height: 6px; border-radius: 50%; background: ${colorsV2.blue100}; }
.wk-toeic-preview__parts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 24px;
  border-bottom: 1px solid ${colorsV2.gray20};
  background-color: ${colorsV2.gray10};
}
.wk-toeic-preview__body { padding: 24px; display: grid; row-gap: 24px; }
.wk-toeic-preview__directions { font-size: 14px; color: ${colorsV2.gray140}; font-style: italic; }
.wk-toeic-preview__group-title { font-weight: 600; font-size: 15px; color: ${colorsV2.gray180}; }
.wk-toeic-preview__passage {
  border: 1px solid ${colorsV2.gray20};
  border-radius: 8px;
  padding: 16px;
  white-space: pre-wrap;
  font-size: 14px;
  color: ${colorsV2.gray180};
  display: grid;
  row-gap: 8px;
}
.wk-toeic-preview__mail-header {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: ${colorsV2.gray120};
  border-bottom: 1px solid ${colorsV2.gray20};
  padding-bottom: 8px;
}
.wk-toeic-preview__script {
  background-color: ${colorsV2.gray10};
  border-left: 3px solid ${colorsV2.primary100};
  border-radius: 6px;
  padding: 12px 16px;
  white-space: pre-wrap;
  font-size: 13px;
  color: ${colorsV2.gray140};
}
.wk-toeic-preview__question { display: grid; row-gap: 6px; font-size: 14px; color: ${colorsV2.gray180}; }
.wk-toeic-preview__options { display: grid; row-gap: 4px; }
.wk-toeic-preview__option { display: flex; gap: 8px; color: ${colorsV2.gray160}; }
.wk-toeic-preview__option-key { font-weight: 600; }
.wk-toeic-preview__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  border-top: 1px solid ${colorsV2.gray20};
  background-color: ${colorsV2.gray10};
}
`;

/** PreviewHeaderContent doltech — skill switch chỉ với các testType có Listening/Reading. */
function PreviewHeaderContent(props: {
  title: string;
  testName: string;
  testType: string;
  skillSelected: string;
  onSelectSkill: (skill: string) => void;
}) {
  const { title, testName, testType, skillSelected, onSelectSkill } = props;
  const showListening = ['FULL_TEST', 'LISTENING', 'FULL_LISTENING'].includes(testType);
  const showReading = ['FULL_TEST', 'READING', 'FULL_READING'].includes(testType);
  return (
    <div className="wk-toeic-preview__header">
      <div>
        <div className="wk-toeic-preview__title">{title}</div>
        <div className="wk-toeic-preview__testname">{testName}</div>
      </div>
      <div className="wk-toeic-preview__skills">
        {showListening && (
          <button
            type="button"
            className={`wk-toeic-preview__skill${skillSelected === 'LISTENING' ? ' wk-toeic-preview__skill--active' : ''}`}
            onClick={() => onSelectSkill('LISTENING')}
          >
            {skillSelected === 'LISTENING' && <span className="wk-toeic-preview__skill-dot" />}
            Listening
          </button>
        )}
        {showReading && (
          <button
            type="button"
            className={`wk-toeic-preview__skill${skillSelected === 'READING' ? ' wk-toeic-preview__skill--active' : ''}`}
            onClick={() => onSelectSkill('READING')}
          >
            {skillSelected === 'READING' && <span className="wk-toeic-preview__skill-dot" />}
            Reading
          </button>
        )}
      </div>
    </div>
  );
}

/** Render 1 group câu — passage/audio script + questions. */
function GroupBody(props: { group: ToeicTestRecord['parts'][number]['groups'][number] }) {
  const { group } = props;
  return (
    <div style={{ display: 'grid', rowGap: 12 }}>
      <div className="wk-toeic-preview__group-title">{group.title}</div>
      {group.passage && (
        <div className="wk-toeic-preview__passage">
          {group.passage.headerContent && (
            <div className="wk-toeic-preview__mail-header">
              <span>To: {group.passage.headerContent.to}</span>
              <span>From: {group.passage.headerContent.from}</span>
              <span>Date: {group.passage.headerContent.date}</span>
            </div>
          )}
          {group.passage.title && <strong>{group.passage.title}</strong>}
          <span>{group.passage.body}</span>
        </div>
      )}
      {group.audioScript && <div className="wk-toeic-preview__script">{group.audioScript}</div>}
      {group.questions.map((q) => (
        <div key={q.id} className="wk-toeic-preview__question">
          <span>
            {q.number}. {q.content}
          </span>
          <div className="wk-toeic-preview__options">
            {q.options.map((opt) => (
              <span key={opt.key} className="wk-toeic-preview__option">
                <span className="wk-toeic-preview__option-key">{opt.key}.</span>
                <span>{opt.content}</span>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export interface ToeicPreviewProps {
  api: ToeicDataApi;
  id: string;
  onBack: () => void;
}

/** PreviewToeicFullTest skeleton — đề read-only + điều hướng part/câu. */
export function ToeicPreview(props: ToeicPreviewProps) {
  const { api, id, onBack } = props;
  const record = useMemo(() => api.getDetail(id), [api, id]);

  // FULL_TEST — skill switch Listening/Reading (skillSelected doltech); partInfos ghép
  // từ 2 đề con (listeningArr.concat(readingArr)).
  const [skillSelected, setSkillSelected] = useState<'LISTENING' | 'READING'>('LISTENING');
  const [partIdx, setPartIdx] = useState(0);

  const parts = useMemo<ToeicTestRecord['parts']>(() => {
    if (!record) return [];
    if (record.testType === 'FULL_TEST') {
      const lis = api.getDetail(record.contentIds?.[0] ?? '');
      const read = api.getDetail(record.contentIds?.[1] ?? '');
      return [...(lis?.parts ?? []), ...(read?.parts ?? [])];
    }
    return record.parts;
  }, [api, record]);

  if (!record) {
    return (
      <Flex vertical gap={12}>
        <style>{css}</style>
        <Tag>Không tìm thấy đề {id}</Tag>
        <Button onClick={onBack}>Back to listing</Button>
      </Flex>
    );
  }

  const part = parts[Math.min(partIdx, Math.max(0, parts.length - 1))];
  const title = record.testType === 'FULL_TEST' ? 'Full test preview' : 'Preview';

  return (
    <div className="wk-toeic-preview">
      <style>{css}</style>
      <PreviewHeaderContent
        title={title}
        testName={record.testName}
        testType={record.testType}
        skillSelected={skillSelected}
        onSelectSkill={(skill) => {
          setSkillSelected(skill as 'LISTENING' | 'READING');
          setPartIdx(skill === 'READING' ? 4 : 0); // part 5 = index 4 sau khi concat
        }}
      />
      <div className="wk-toeic-preview__parts" role="tablist" aria-label="Parts">
        {parts.map((p, i) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={i === partIdx}
            onClick={() => setPartIdx(i)}
            style={{
              border: '1px solid',
              borderRadius: 8,
              padding: '6px 12px',
              cursor: 'pointer',
              fontSize: 13,
              borderColor: i === partIdx ? colorsV2.primary100 : colorsV2.gray20,
              color: i === partIdx ? colorsV2.primary140 : colorsV2.gray140,
              background: i === partIdx ? colorsV2.primary10 : colorsV2.white100,
            }}
          >
            {p.partName}
          </button>
        ))}
        {parts.length === 0 && <span style={{ color: colorsV2.gray120 }}>Chưa ghép part nào.</span>}
      </div>
      <div className="wk-toeic-preview__body">
        {part?.directions && <div className="wk-toeic-preview__directions">{part.directions}</div>}
        {part?.groups.map((group) => (
          <GroupBody key={group.id} group={group} />
        ))}
      </div>
      <div className="wk-toeic-preview__footer">
        <Button
          disabled={partIdx <= 0}
          onClick={() => setPartIdx(partIdx - 1)}
          aria-label="Back to previous part"
        >
          Back
        </Button>
        <span style={{ fontSize: 13, color: colorsV2.gray120 }}>
          {part ? `${part.partName} — ${part.totalQuestions} câu` : ''}
        </span>
        <Button
          disabled={partIdx >= parts.length - 1}
          onClick={() => setPartIdx(partIdx + 1)}
          aria-label="Go to next part"
        >
          Next
        </Button>
      </div>
    </div>
  );
}
