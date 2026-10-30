// @wakii/question-editor — barrel (export map "@wakii/fe-shared/question-editor").
// Consumed QUA SOURCE như fe-shared/question (precent T1/T2). Wizard parts
// (steps/UI) nằm ở remote `authoring` — package này là model + editors.
export * from './src/wizard-config';
export * from './src/review-state';
export * from './src/revision';
export * from './src/edit-lock';
// excel-import re-export chọn lọc — `ExcelImportMode` đã export từ wizard-config
// (tránh TS2308 ambiguous re-export).
export {
  detectDelimiter,
  parseDelimited,
  rowsToRecords,
  DEFAULT_COLUMN_MAP,
  type ColumnMap,
  type ImportRow,
  parseOptionsCell,
  buildQuestionFromRecord,
  validateImport,
  type ValidateResult,
  type RowError,
  runValidateImport,
  runQueueImport,
  type ImportRunResult,
  type ImportJob,
  type ImportJobStatus,
  type ExcelImportApi,
} from './src/excel-import';
export * from './src/editors/types';
export * from './src/editors/registry';
export * from './src/editors/blank-data-entry';
export * from './src/editors/registerAll';
export { CompletionWithHintEditor } from './src/editors/CompletionWithHintEditor';
export { MatchingEditor } from './src/editors/MatchingEditor';
export { OptionsAnswerEditor } from './src/editors/OptionsAnswerEditor';
export { PassageScriptEditor, emptyPassageDoc } from './src/editors/PassageScriptEditor';
export type { PassageDoc } from './src/editors/PassageScriptEditor';
export { FlowChartComplexEditor, nodesFromQuestion, newNodeId } from './src/editors/FlowChartComplexEditor';
export type { FlowNode } from './src/editors/FlowChartComplexEditor';
