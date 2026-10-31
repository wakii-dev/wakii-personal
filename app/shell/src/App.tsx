import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { store, useAppDispatch } from './auth/store';
import { bootstrapSession } from './auth/session-slice';
import { LoginPage } from './auth/login';
import { Layout } from './components/Layout';
import { RemoteSlot } from './components/RemoteSlot';
import { RequireAuth } from './components/RequireAuth';
import { ExamPage } from './pages/ExamPage';
import { ExercisePage } from './pages/ExercisePage';
import { ResultPageRoute } from './pages/ResultPage';
import { TestFlowPage } from './pages/TestFlowPage';
import { HomePage } from './pages/HomePage';
import { HomePage as MyClassesHomePage } from './pages/my-classes/HomePage';
import { CourseDetailRoute } from './pages/my-classes/CourseDetailPage';
import { SheetKioskRoute } from './pages/sheet/SheetLoginPage';
import { ReferralPortalPage } from './pages/referral/ReferralPortalPage';

/** Kích hoạt re-hydrate session từ refresh cookie ĐÚNG 1 lần khi host mount
 * (S2-T4 Step 2) — trước khi xong, session status 'booting' nên RequireAuth
 * spinner thay vì redirect. Render null — chỉ là side-effect hook. Đặt TRONG
 * AppRoutes để unit test mount AppRoutes cũng chạy đúng vòng đời session. */
function SessionBootstrap() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    void dispatch(bootstrapSession());
  }, [dispatch]);
  return null;
}

/** Routes inner — tách riêng để test mount được với MemoryRouter. */
export function AppRoutes() {
  return (
    <>
      <SessionBootstrap />
      <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        {/* Remote slots theo registry conventions/08: expose ./TasksPage, ./ActivityPage (SF-6 impl) */}
        <Route
          path="/tasks"
          element={
            <RequireAuth>
              <RemoteSlot name="tasks" exposedModule="./TasksPage" />
            </RequireAuth>
          }
        />
        <Route
          path="/activity"
          element={
            <RequireAuth>
              <RemoteSlot name="activity" exposedModule="./ActivityPage" />
            </RequireAuth>
          }
        />
        <Route
          path="/ai-mock-test"
          element={
            <RequireAuth>
              <RemoteSlot name="ai-mock-test" exposedModule="./AiMockTestPage" />
            </RequireAuth>
          }
        />
        {/* T4 student flow: đề → đáp án → nộp → kết quả (exams-svc qua exam-api) */}
        <Route
          path="/exam/:id"
          element={
            <RequireAuth>
              <ExamPage />
            </RequireAuth>
          }
        />
        {/* Exam state-machine đầy đủ (port 1:1 do-entrance-test/do-final-test):
            Introduction → Preparation(device-check) → QUESTION(ExamRunner) →
            Finished/Submitted/Expired/Inprogress. Là bản full-flow của /exam/:id */}
        <Route
          path="/test/:id"
          element={
            <RequireAuth>
              <TestFlowPage />
            </RequireAuth>
          }
        />
        {/* Result screen parity (port 1:1 student-test-result) — nhận attemptId sau nộp bài */}
        <Route
          path="/result/:userTestId"
          element={
            <RequireAuth>
              <ResultPageRoute />
            </RequireAuth>
          }
        />
        {/* Exercise flow (port 1:1 do-exercise engine, 55 renderer) — demo flow
            cục bộ trong ExercisePage, nối exercise-svc sau */}
        <Route
          path="/exercise/:exerciseId"
          element={
            <RequireAuth>
              <ExercisePage />
            </RequireAuth>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* LMS student dashboard (port 1:1 lms-student) — tự render shell riêng
          (LmsShell 64/264px), đặt NGOÀI Layout để không lồng chrome 2 tầng */}
      <Route
        path="/my-classes"
        element={
          <RequireAuth>
            <MyClassesHomePage />
          </RequireAuth>
        }
      />
      {/* LMS course detail (port 1:1 lms-student course-detail) — 24 MENU_KEY
          qua query ?menu=&weekKey= theo pattern worker định nghĩa */}
      <Route
        path="/my-classes/courses/:courseId"
        element={
          <RequireAuth>
            <CourseDetailRoute />
          </RequireAuth>
        }
      />
      {/* Kiosk public sheets (port 1:1 lms-student /sheet/*) — PUBLIC route:
          kiosk gate bằng test-code bên trong trang, không dùng session user */}
      <Route path="/sheet/:type/:id" element={<SheetKioskRoute />} />
      {/* Referral user portal (port 1:1 referral-user) — portal tự route nội bộ
          theo section (sectionFromPath hỗ trợ deep-link /redemption, /profile) */}
      <Route
        path="/referral/*"
        element={
          <RequireAuth>
            <ReferralPortalPage />
          </RequireAuth>
        }
      />
      </Routes>
    </>
  );
}

// QueryClient của HOST — react-query MF singleton nên remotes (in-shell) dùng chung
// cache này: create task (remote tasks) → invalidate feed (remote activity) cùng nguồn.
// retry: false — demo fail hiển thị tức thì; refetchOnWindowFocus off cho demo ổn định.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

export function App() {
  return (
    // One Redux store owned by the shell (§14.2) — remotes register slices vào đây
    // khi cần; KHÔNG persist session (re-hydrate từ cookie, session-slice.ts header).
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  );
}
