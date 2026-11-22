// App — routing admin. ThemeProvider (UiKitProvider dark/light) bọc toàn app —
// theme 1 click ở bất kỳ đâu (Header/Sidebar/Settings) đổi cả subtree. AppRoutes
// tách riêng để test render với MemoryRouter.
import { BrowserRouter, Route, Routes } from 'react-router';
import { AdminLayout } from './layout/AdminLayout.js';
import { ThemeProvider } from './theme.js';
import { Dashboard } from './pages/Dashboard.js';
import { Users } from './pages/Users.js';
import { UploadPage } from './pages/UploadPage.js';
import { HooksDemo } from './pages/HooksDemo.js';
import { ComponentsDemo } from './pages/ComponentsDemo.js';
import { Settings } from './pages/Settings.js';
// Teacher workspace (port 1:1 doltech lms-teacher) — shell riêng 64/264px nên
// đặt NGOÀI AdminLayout (mirror app/shell: /my-classes ngoài Layout).
import { TeacherWorkspace } from './sections/teacher/TeacherWorkspace.js';
// Teacher consoles (wave P2) — tự chứa shell như TeacherWorkspace, NGOÀI AdminLayout.
import { AssignmentConsolePage } from './sections/assignment/AssignmentConsole.js';
import { FinalTestWorkspace } from './sections/final-test/FinalTestWorkspace.js';
// P2-6/P2-7 consoles — shell tự chứa, NGOÀI AdminLayout.
import { CsOpsConsolePage } from './sections/cs-ops/CsOpsConsole.js';
import { CenterWorkspace } from './sections/center/CenterWorkspace.js';
import { ProgramWorkspace } from './sections/program/ProgramWorkspace.js';
// P2-8 referral ops (KYC / withdrawal / complaint / suspicious / program).
import { ReferralOpsConsolePage } from './sections/referral-ops/ReferralOpsConsole.js';
// P2-11 marking tools (entrance queue / manage-by-company / AI streaming marking).
import { MarkingConsolePage } from './sections/marking/MarkingConsole.js';

export function AppRoutes() {
  return (
    <Routes>
      {/* LMS teacher workspace (HOI-10) — header + sider dol-tech riêng */}
      <Route path="/teacher" element={<TeacherWorkspace />} />
      {/* P2-4 assignment-correction console (6 tab) + P2-5 final-test marking */}
      <Route path="/teacher/assignment" element={<AssignmentConsolePage />} />
      <Route path="/teacher/final-test/*" element={<FinalTestWorkspace />} />
      {/* P2-6 cs-ops (ECCS daily task + entrance dashboard) + P2-7 center/program director */}
      <Route path="/cs-ops" element={<CsOpsConsolePage />} />
      <Route path="/center/*" element={<CenterWorkspace />} />
      <Route path="/program/*" element={<ProgramWorkspace />} />
      {/* P2-8 referral ops console */}
      <Route path="/referral-ops" element={<ReferralOpsConsolePage />} />
      {/* P2-11 marking tools console */}
      <Route path="/marking" element={<MarkingConsolePage />} />
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/users" element={<Users />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/demo/hooks" element={<HooksDemo />} />
        <Route path="/demo/components" element={<ComponentsDemo />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  );
}
