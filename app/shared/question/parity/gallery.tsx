// Parity gallery — entry được esbuild bundle thành 1 file cho Playwright chụp
// (S3a-T2 Step 4). URL params:
//   ?fixture=<id>   — id trong PARITY_FIXTURES (mặc định single-choice)
//   &mobile=1       — ép MobileComponent (forceMobile)
//   &value=prefill  — dùng value mẫu (đáp án đã chọn một phần) — mặc định ON
// Value mẫu per fixture: shape đúng userAnswers để screenshot thể hiện state
// "đang làm bài" (legacy staging screenshots đối chiếu cũng là state giữa chừng).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QuestionRenderer } from '../src/renderers/QuestionRenderer';
import { PARITY_FIXTURES } from '../fixtures';

// css của ui-kit — esbuild bóc thành gallery.css, gallery.html link vào
import '@wakii/ui-kit/styles/ui-kit.css';

const params = new URLSearchParams(window.location.search);
const fixtureId = params.get('fixture') ?? 'single-choice';
const forceMobile = params.get('mobile') === '1';

/** Value prefill theo semantic — đang-làm-bài state cho screenshot. */
function prefillValue(fixtureId: string): unknown {
  switch (fixtureId) {
    case 'single-choice':
      return ['b'];
    case 'multi-choice':
      return ['a'];
    case 'three-way':
      return [{ statementId: 's1', value: 'false' }];
    case 'select-per-statement':
      return [{ statementId: 'p1', optionKey: 'h1' }];
    case 'text-blank':
      return [{ blankId: 'bl1', userAnswer: 'Pacific Ocean' }];
    case 'select-into-blank':
      return [{ blankId: 'bl1', optionKey: 'o1' }];
    case 'drag-pair':
      return [{ spotId: 'sp1', optionKey: 'x1' }];
    case 'ordered-list':
      return ['k2', 'k1', 'k3'];
    case 'record-audio':
      return undefined;
    case 'categorize':
      return [{ itemId: 'it1', categoryId: 'cat-a' }];
    case 'table-completion':
      return [{ blankId: 'tb1', userAnswer: '125 million' }];
    case 'diagram-label':
      return [{ blankId: 'dg1', userAnswer: 'evaporation' }];
    default:
      return undefined;
  }
}

function Gallery() {
  const question = PARITY_FIXTURES[fixtureId];
  return (
    <div style={{ maxWidth: 720, margin: '24px auto', padding: '0 16px' }}>
      <h1 style={{ fontSize: 18, marginBottom: 4 }}>
        {fixtureId} {forceMobile ? '(mobile variant)' : ''}
      </h1>
      {question ? (
        <QuestionRenderer
          question={question}
          value={prefillValue(fixtureId)}
          onChange={() => {}}
          forceMobile={forceMobile}
        />
      ) : (
        <p style={{ color: 'red' }}>Không có fixture "{fixtureId}"</p>
      )}
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Gallery />
    </StrictMode>,
  );
}
