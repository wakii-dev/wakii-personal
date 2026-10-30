// AiMockTestPage — SAMPLE scaffold: Card + Table from @wakii/ui-kit with mock data.
// Replace with real data: use @wakii/fe-shared (api-client/error-envelope —
// READ-LOCKED, consume without editing) + react-query (already shared as a singleton
// with the shell). In-shell: the shell provides the QueryClientProvider (singleton) —
// do NOT wrap again here.
import { Card, Table, Tag, type TableColumn } from '@wakii/ui-kit';

interface SampleRow {
  id: string;
  name: string;
  state: 'sample';
}

const SAMPLE_ROWS: SampleRow[] = [
  { id: 's-1', name: 'sample row 1', state: 'sample' },
  { id: 's-2', name: 'sample row 2', state: 'sample' },
];

const columns: TableColumn<SampleRow>[] = [
  { key: 'id', title: 'ID', width: '120px' },
  { key: 'name', title: 'Name' },
  {
    key: 'state',
    title: 'State',
    render: () => <Tag>SAMPLE</Tag>,
  },
];

export function AiMockTestPage() {
  return (
    <Card title="AiMockTest" extra={<Tag>MF remote — gen-app --remote</Tag>}>
      <Table<SampleRow>
        columns={columns}
        dataSource={SAMPLE_ROWS}
        rowKey="id"
        striped
        size="small"
      />
    </Card>
  );
}
