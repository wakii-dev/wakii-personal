// @wakii/question — barrel. Consumed qua source như fe-shared
// (export map: "@wakii/fe-shared/question" → app/shared/question/index.ts).
// Layout theo brief S3a-T1: schema tách base/semantics, registry surface cho T2.
export * from './src/schema/base';
export * from './src/schema/semantics';
export * from './src/registry';
export * from './src/legacy-map';
