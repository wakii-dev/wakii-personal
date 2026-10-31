// ReferralPortalPage — shell Referral user portal /referral/* (port
// LayoutReferralUser + UserReferralLayoutStateful + SidebarReferralUser doltech):
//   grid 300px / minmax(0,1fr) full-height, nền neutral10, sidebar trắng
//   border-right gray20 (ReferralSider), content phải overflow auto.
//
// ⚠️ SELF-CONTAINED (override coordinator — concurrent workers trong app/shell):
//   KHÔNG đụng App.tsx/Layout.tsx. Sub-route overview/redemption/profile được
//   route NỘI BỘ bằng state (không dùng react-router route) — coordinator wire
//   <Route path="/referral/*" element={<ReferralPortalPage />} /> và truyền
//   initialSection nếu cần deep-link (prop hoặc đọc location.pathname dưới đây).
//
// ⚠️ DIVERGENCE (auth) — doltech referral-user là app Next.js ĐỘC LẬP với
//   email/password auth riêng (pages login / sign-up / retrieve-password /
//   login-by-code / onboarding / blocked + UserReferralLayoutStateful redirect
//   firstUpdatePersonalInfo → onboarding, BLOCKED → blocked). Wakii TÁI DÙNG
//   session auth sẵn có của shell: RequireAuth do route của coordinator lo,
//   portal không port các trang auth đó; reminder modals (useUserReminderAction)
//   cũng chưa port — TODO khi referral service có reminder contract.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { ReferralSider } from '../../components/referral/ReferralSider';
import { colorsV2 } from '../../components/referral/referral-tokens';
import { useReferralProfile } from './referral-api';
import { OverviewPage } from './OverviewPage';
import { RedemptionPage } from './RedemptionPage';
import { ProfilePage } from './ProfilePage';

export type ReferralPortalSection = 'overview' | 'redemption' | 'profile';

/** Map path /referral/* → section nội bộ (deep-link khi coordinator wire route). */
export function sectionFromPath(pathname: string): ReferralPortalSection {
  if (pathname.startsWith('/referral/redemption')) return 'redemption';
  if (pathname.startsWith('/referral/profile')) return 'profile';
  return 'overview';
}

/** Map section nội bộ → path sider (đảo của sectionFromPath). */
const SECTION_PATHS: Record<ReferralPortalSection, string> = {
  overview: '/referral',
  redemption: '/referral/redemption',
  profile: '/referral/profile',
};

export interface ReferralPortalPageProps {
  /** Section khởi tạo (default: suy từ location.pathname). */
  initialSection?: ReferralPortalSection;
  /** Tắt đồng bộ location → state (test). */
  syncLocation?: boolean;
}

export function ReferralPortalPage({ initialSection, syncLocation = true }: ReferralPortalPageProps) {
  const location = useLocation();
  const [section, setSection] = useState<ReferralPortalSection>(
    initialSection ?? (syncLocation ? sectionFromPath(location.pathname) : 'overview'),
  );
  const { data: profileData } = useReferralProfile();

  // Deep-link: route /referral/redemption | /referral/profile → section tương ứng.
  useEffect(() => {
    if (syncLocation) {
      setSection(sectionFromPath(location.pathname));
    }
  }, [location.pathname, syncLocation]);

  const handleNavigate = (path: string) => setSection(sectionFromPath(path));

  return (
    <div
      className="layout-referral-user"
      style={{ height: '100vh', backgroundColor: colorsV2.neutral10 }}
    >
      <div
        style={{
          height: '100%',
          display: 'grid',
          gridTemplateColumns: '300px minmax(0, 1fr)',
        }}
      >
        <div
          className="layout-referral-sidebar"
          style={{
            backgroundColor: colorsV2.white100,
            borderRight: `1px solid ${colorsV2.gray20}`,
            minHeight: 0,
          }}
        >
          <ReferralSider
            activePath={SECTION_PATHS[section]}
            onNavigate={handleNavigate}
            userInfo={{ name: profileData.personalInfo.name }}
          />
        </div>
        <div className="layout-referral-content" style={{ overflow: 'auto', minHeight: 0 }}>
          {section === 'overview' && <OverviewPage />}
          {section === 'redemption' && <RedemptionPage />}
          {section === 'profile' && <ProfilePage />}
        </div>
      </div>
    </div>
  );
}
