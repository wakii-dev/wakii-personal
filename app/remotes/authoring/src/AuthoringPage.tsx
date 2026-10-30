// AuthoringPage — expose `./AuthoringPage` (DEFAULT export — RemoteSlot render
// module.default, mirror ActivityPage/AiMockTestPage). Demo wizard v1 với
// IELTS reading config + InMemoryWizardApi + user switcher (author/reviewer)
// để nhìn thấy governance gate S3a-T3 Step 3 trong standalone :4004.
// In-shell: shell cấp QueryClientProvider (singleton) — trang này không dùng
// react-query nên không phụ thuộc; mount thẳng như tasks/activity pattern.
import { useMemo, useState } from 'react';
import { Card, Flex, Segmented, Tag } from '@wakii/ui-kit';

import { parseQuestion } from '@wakii/fe-shared/question';
import {
  IELTS_READING_CONFIG,
  ROLE_AUTHOR,
  ROLE_REVIEWER,
  type Actor,
} from '@wakii/fe-shared/question-editor';

import { Wizard } from './wizard/Wizard';
import { InMemoryWizardApi, type WizardApi } from './wizard/wizard-api';

const AUTHOR: Actor = { id: 'data-entry-1', displayName: 'Lan (Data Entry)', roles: [ROLE_AUTHOR] };
const REVIEWER: Actor = {
  id: 'reviewer-1',
  displayName: 'Minh (Reviewer)',
  roles: [ROLE_AUTHOR, ROLE_REVIEWER],
};
const OUTSIDER: Actor = { id: 'viewer-1', displayName: 'Guest', roles: [] };

export interface AuthoringPageProps {
  config?: unknown;
  api?: WizardApi;
}

export default function AuthoringPage(props: AuthoringPageProps) {
  const [roleIdx, setRoleIdx] = useState<string>('author');
  // API + seed passage IELTS — useMemo để giữ state trong suốt phiên demo
  const api = useMemo(() => {
    if (props.api) return props.api;
    return new InMemoryWizardApi({
      seed: {
        passage: {
          title: 'The migration of Arctic terns',
          paragraphs: [
            'The Arctic tern undertakes one of the longest migrations in the animal kingdom.',
            'Recent tracking studies have revealed stopover sites previously unknown to science.',
          ],
        },
      },
      existing: [
        parseQuestion({
          uuid: 'ex-1',
          type: 'QuestionTypeEnum.SINGLE_ANSWER',
          semantic: 'single-choice',
          marked: [],
          markedForReview: false,
          content: 'Which animal has the longest migration?',
          options: [
            { key: 'A', content: 'Arctic tern' },
            { key: 'B', content: 'Swallow' },
          ],
          correctOptions: ['A'],
          userAnswers: [],
        }),
      ],
    });
  }, [props.api]);

  const actor = roleIdx === 'author' ? AUTHOR : roleIdx === 'reviewer' ? REVIEWER : OUTSIDER;

  return (
    <Flex vertical gap={12}>
      <Card size="small" title="Authoring — wizard v1 (IELTS reading demo)">
        <Flex gap={12} align="center" wrap>
          <span>Đăng nhập như:</span>
          <Segmented
            options={[
              { value: 'author', label: 'Author (ONLINE_TESTS_INPUT)' },
              { value: 'reviewer', label: 'Reviewer (+REVIEWER)' },
              { value: 'viewer', label: 'Guest' },
            ]}
            value={roleIdx}
            onChange={(v) => setRoleIdx(String(v))}
          />
          <Tag>
            governance: draft → in_review → approved → published (ADR-0019 — legacy author
            self-publishes)
          </Tag>
        </Flex>
      </Card>
      <Wizard config={props.config ?? IELTS_READING_CONFIG} api={api} actor={actor} />
    </Flex>
  );
}
