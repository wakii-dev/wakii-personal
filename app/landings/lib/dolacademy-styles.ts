// lib/dolacademy-styles.ts — stylesheet site dolacademy (port styled-components
// doltech LandingLayoutDefaultK12/SharedFooterV2/K12AllSubjectsLanding/
// NavbarExamTestResult/SingleTestResultContent essentials). Scoped dưới
// .dolacademy-root. Mọi màu qua var(--dol2-*) (lib/dolacademy-theme.ts từ
// @wakii/fe-shared/dol-theme). Breakpoints 768/1024 như fromScreen doltech.
export const dolacademyCss = String.raw`
.dolacademy-root {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  width: 100%;
  color: var(--dol2-gray-180);
  font-family: var(--dol-font-family);
  background: var(--dol2-white-100);
}

.dolacademy-root a {
  text-decoration: none;
  color: inherit;
}

/* ─── LandingHeaderFullWidth (topbar 64px) ────────────────────────────────── */

.dolacademy-root .dolacademy-topbar-fake,
.dolacademy-root .dolacademy-topbar {
  height: 64px;
  min-height: 64px;
  align-items: center;
}

.dolacademy-root .dolacademy-topbar {
  z-index: 3;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  background-color: var(--dol2-white-100);
  box-shadow: 0 1px 4px var(--dol2-black-shadow-4);
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 0 24px;
}

.dolacademy-root .dolacademy-logo {
  cursor: pointer;
  font-weight: 900;
  font-size: 20px;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.dolacademy-root .dolacademy-logo .logo-highlight {
  color: var(--dol2-primary-100);
}

.dolacademy-root .dolacademy-nav {
  display: none;
  align-items: center;
  gap: 24px;
  flex: 1;
}

.dolacademy-root .dolacademy-nav .nav-item {
  font-size: 14px;
  font-weight: 600;
  color: var(--dol2-gray-180);
  padding: 8px 0;
}

.dolacademy-root .dolacademy-nav .nav-item.selected,
.dolacademy-root .dolacademy-nav .nav-item:hover {
  color: var(--dol2-primary-100);
}

.dolacademy-root .dolacademy-header-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 16px;
}

.dolacademy-root .dolacademy-signup-button {
  display: inline-block;
  background-color: var(--dol2-primary-100);
  color: var(--dol2-white-100);
  font-size: 14px;
  font-weight: 600;
  padding: 8px 20px;
  border-radius: 8px;
}

@media (min-width: 768px) {
  .dolacademy-root .dolacademy-nav {
    display: flex;
  }
}

/* ─── Body ────────────────────────────────────────────────────────────────── */

.dolacademy-root .dolacademy-body {
  padding: 88px 16px 48px;
}

.dolacademy-root .dolacademy-limit-container {
  margin: 0 auto;
  max-width: 1080px;
}

@media (min-width: 768px) {
  .dolacademy-root .dolacademy-body {
    padding: 88px 24px 64px;
  }
}

/* ─── SectionHomeHero (K12AllSubjectsLanding) ─────────────────────────────── */

.dolacademy-root .dolacademy-hero {
  border-radius: 16px;
  padding: 48px 32px;
  background: var(--dol2-green-10);
  display: grid;
  gap: 16px;
}

.dolacademy-root .dolacademy-hero h1 {
  margin: 0;
  font-size: 32px;
  line-height: 1.25;
  font-weight: 800;
  color: var(--dol2-gray-180);
}

.dolacademy-root .dolacademy-hero p {
  margin: 0;
  font-size: 16px;
  line-height: 1.6;
  color: var(--dol2-black-70);
}

.dolacademy-root .dolacademy-hero .hero-cta {
  justify-self: start;
  background-color: var(--dol2-primary-100);
  color: var(--dol2-white-100);
  font-size: 14px;
  font-weight: 600;
  padding: 12px 24px;
  border-radius: 8px;
}

/* ─── Subject grid (K12AllExamTestLanding cards) + HSA schools ────────────── */

.dolacademy-root .dolacademy-section {
  margin-top: 48px;
  display: grid;
  gap: 20px;
}

.dolacademy-root .dolacademy-section h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  color: var(--dol2-gray-180);
}

.dolacademy-root .dolacademy-section .section-sub {
  margin: 0;
  font-size: 14px;
  color: var(--dol2-black-70);
}

.dolacademy-root .dolacademy-card-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: 1fr;
}

@media (min-width: 768px) {
  .dolacademy-root .dolacademy-card-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .dolacademy-root .dolacademy-card-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

.dolacademy-root .dolacademy-card {
  border: 1px solid var(--dol2-neutral-20);
  border-radius: 12px;
  padding: 20px;
  display: grid;
  gap: 8px;
  align-content: start;
  background: var(--dol2-white-100);
}

.dolacademy-root .dolacademy-card .card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--dol2-gray-180);
}

.dolacademy-root .dolacademy-card .card-meta {
  margin: 0;
  font-size: 13px;
  color: var(--dol2-black-60);
}

.dolacademy-root .dolacademy-card .card-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--dol2-primary-100);
}

/* ─── OneColumnStaticPage content ─────────────────────────────────────────── */

.dolacademy-root .one-column-content h1 {
  font-size: 28px;
  font-weight: 800;
  color: var(--dol2-gray-180);
  margin: 0 0 16px;
}

.dolacademy-root .one-column-content h2 {
  font-size: 20px;
  font-weight: 700;
  color: var(--dol2-gray-180);
  margin: 32px 0 8px;
}

.dolacademy-root .one-column-content h3 {
  font-size: 16px;
  font-weight: 700;
  color: var(--dol2-gray-180);
  margin: 24px 0 8px;
}

.dolacademy-root .one-column-content p {
  font-size: 16px;
  line-height: 1.75;
  color: var(--dol2-black-70);
  margin: 0 0 12px;
}

.dolacademy-root .one-column-content a {
  color: var(--dol2-primary-100);
}

/* ─── Contact page ────────────────────────────────────────────────────────── */

.dolacademy-root .dolacademy-contact-list {
  display: grid;
  gap: 8px;
  margin: 0 0 24px;
}

.dolacademy-root .dolacademy-contact-list .contact-row {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 8px;
  font-size: 14px;
}

.dolacademy-root .dolacademy-contact-list .contact-label {
  font-weight: 700;
  color: var(--dol2-gray-180);
}

.dolacademy-root .dolacademy-contact-list a {
  color: var(--dol2-primary-100);
  word-break: break-all;
}

/* ─── Test player (NavbarExamTestResult + AttemptSelection parity) ────────── */

.dolacademy-root .dolacademy-player {
  border: 1px solid var(--dol2-neutral-20);
  border-radius: 12px;
  padding: 24px;
  display: grid;
  gap: 12px;
  background: var(--dol2-white-100);
}

.dolacademy-root .dolacademy-player .player-grade {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dol2-green-100);
  background: var(--dol2-green-10);
  border-radius: 999px;
  padding: 4px 12px;
  justify-self: start;
}

.dolacademy-root .dolacademy-player h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  color: var(--dol2-gray-180);
}

.dolacademy-root .dolacademy-player .player-name {
  margin: 0;
  font-size: 14px;
  color: var(--dol2-black-70);
}

.dolacademy-root .dolacademy-player .player-note {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--dol2-black-70);
  border-left: 3px solid var(--dol2-primary-10);
  padding-left: 12px;
}

.dolacademy-root .dolacademy-player .player-cta {
  justify-self: start;
  background-color: var(--dol2-primary-100);
  color: var(--dol2-white-100);
  font-size: 14px;
  font-weight: 600;
  padding: 10px 20px;
  border-radius: 8px;
}

.dolacademy-root .dolacademy-player .player-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
}

.dolacademy-root .dolacademy-player .player-links a {
  color: var(--dol2-primary-100);
  font-weight: 600;
}

/* ─── SharedFooterV2BeforeLogin (3 cột + copyright) ───────────────────────── */

.dolacademy-root .dolacademy-footer {
  background: var(--dol2-gray-10);
  padding: 40px 16px 24px;
}

.dolacademy-root .dolacademy-footer .footer-columns {
  max-width: 1080px;
  margin: 0 auto;
  display: grid;
  gap: 24px;
  grid-template-columns: 1fr;
}

@media (min-width: 768px) {
  .dolacademy-root .dolacademy-footer .footer-columns {
    grid-template-columns: repeat(3, 1fr);
  }
}

.dolacademy-root .dolacademy-footer .footer-group .title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--dol2-gray-180);
  margin-bottom: 12px;
}

.dolacademy-root .dolacademy-footer .footer-group .link-list {
  display: grid;
  gap: 8px;
}

.dolacademy-root .dolacademy-footer .footer-group a {
  font-size: 13px;
  color: var(--dol2-black-70);
}

.dolacademy-root .dolacademy-footer .footer-copy-right {
  max-width: 1080px;
  margin: 32px auto 0;
  padding-top: 16px;
  border-top: 1px solid var(--dol2-neutral-20);
  font-size: 12px;
  color: var(--dol2-black-60);
}
`;
