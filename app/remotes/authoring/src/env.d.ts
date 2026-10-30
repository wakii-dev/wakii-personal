// Build-time env injected by the rspack DefinePlugin (conventions/06 — no hardcoding)
declare const __API_BASE_URL__: string;
// CSS side-effect imports (fe-shared tokens/base — rspack experiments.css); defensive
declare module '*.css';
