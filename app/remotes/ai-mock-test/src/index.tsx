// MF container entry — async boundary REQUIRED (RUNTIME-006, the tasks pattern):
// the entry must not import shared statically — the share scope must init first. The
// shell loads expose './AiMockTestPage' through this entry; standalone does NOT run in-shell.
import('./standalone').catch((err: unknown) => {
  // chunk/CSS load failure → an empty silent root — surface it immediately
  document.body.textContent = `Standalone load fail: ${err instanceof Error ? err.message : String(err)}`;
});
