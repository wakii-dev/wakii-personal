// lib/grammar-styles.ts — stylesheet site grammar (port styled-components
// doltech GrammarLandingPageLayout/HeaderLayout/GrammarNavigation/SectionHomeHero/
// GrammarAnimatedTopicGroups/ChipTopicHero/SectionHomeReasons/CardHomeReason/
// SectionHomeTheory/GrammarCardBlog*/GrammarReadingStatus/ChipTopicInBlog/
// SectionLessonHero/SectionLessonSideBar/GrammarSideBarItem/GrammarLessonList/
// SectionLessonListingNotAuthor*/EmptyLesson/GrammarSearchResult{Found,NotFound}/
// GrammarDetailLesson essentials/GrammarLandingPageFooterLayout).
// Scoped dưới .grammar-root. Mọi màu qua var(--dol2-*) (lib/theme-v2.ts từ
// @wakii/fe-shared/dol-theme). Breakpoints fromScreen(768/769/1024/1128).
export const grammarCss = String.raw`
.grammar-root {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  width: 100%;
  color: var(--dol2-gray-180);
  font-family: var(--dol-font-family);
  background: var(--dol-white-100);
}

.grammar-root a {
  text-decoration: none;
  color: inherit;
}

.grammar-root img {
  max-width: 100%;
  display: block;
}

/* ─── GrammarLandingPageHeaderLayout (topbar 64px) ───────────────────────── */

.grammar-root .grammar-topbar-fake,
.grammar-root .grammar-topbar {
  height: 64px;
  min-height: 64px;
  max-height: 64px;
  align-items: center;
}

.grammar-root .grammar-topbar {
  z-index: 3;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  background-color: var(--dol-white-100);
  box-shadow: 0 1px 4px var(--dol-black-shadow-4);
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  padding: 0 16px;
}

.grammar-root .grammar-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.grammar-root .grammar-header-middle {
  display: none;
  justify-content: center;
}

.grammar-root .grammar-header-right {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 16px;
}

.grammar-root .grammar-logo {
  cursor: pointer;
  font-weight: 900;
  font-size: 20px;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.grammar-root .grammar-logo .logo-highlight {
  color: var(--dol2-purple-100);
}

.grammar-root .mobile-icon {
  display: block;
}

@media (min-width: 768px) {
  .grammar-root .grammar-topbar {
    padding: 0 24px;
    grid-template-columns: repeat(3, 1fr);
  }
  .grammar-root .grammar-header-middle {
    display: flex;
  }
  .grammar-root .mobile-icon {
    display: none;
  }
}

@media (min-width: 1128px) {
  .grammar-root .grammar-topbar {
    padding: 0 32px;
  }
}

/* GrammarNavigation */
.grammar-root .grammar-nav {
  display: grid;
  grid-auto-flow: column;
  gap: 40px;
  align-items: center;
  grid-template-columns: max-content;
  height: 100%;
}

.grammar-root .grammar-nav .nav-item {
  cursor: pointer;
  display: flex;
  height: 64px;
  width: max-content;
  align-items: center;
  border-bottom: 2px solid transparent;
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dol-black-100);
}

.grammar-root .grammar-nav a.nav-item:hover,
.grammar-root .grammar-nav .nav-item.selected {
  border-bottom: 2px solid var(--dol2-purple-100);
}

/* GrammarSignUpButton */
.grammar-root .grammar-signup-button {
  display: inline-grid;
  place-items: center;
  background-color: var(--dol2-purple-100);
  color: var(--dol-white-100);
  border: none;
  border-radius: 8px;
  height: 40px;
  padding: 0 16px;
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
  width: max-content;
}

.grammar-root .grammar-search-button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 18px;
  color: var(--dol2-gray-160);
}

/* ─── SectionHomeHero ────────────────────────────────────────────────────── */

.grammar-root .grammar-hero {
  background-color: var(--dol2-purple-10);
  padding: 120px 0;
  display: flex;
  justify-content: center;
}

.grammar-root .grammar-hero .content {
  display: flex;
  flex-direction: column;
  align-items: center;
  row-gap: 80px;
  width: 100%;
}

.grammar-root .grammar-hero .text-wrapper-outer {
  display: flex;
  flex-direction: column;
  align-items: center;
  row-gap: 32px;
}

.grammar-root .grammar-hero .text-wrapper {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  text-align: center;
  padding: 0 16px;
  row-gap: 16px;
}

.grammar-root .grammar-hero-title {
  font-weight: 700;
  font-size: 48px;
  line-height: 57px;
  color: var(--dol2-gray-180);
  margin: 0;
}

.grammar-root .grammar-hero-title .highlight {
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-hero-title .underline {
  border-bottom: 4px solid var(--dol-primary-100);
}

.grammar-root .grammar-hero-description {
  color: var(--dol2-gray-160);
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

@media (min-width: 768px) {
  .grammar-root .grammar-hero .text-wrapper {
    width: 712px;
    padding: 0;
  }
}

/* GrammarAnimatedTopicGroups */
.grammar-root .topic-groups {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  overflow: hidden;
  row-gap: 16px;
  position: relative;
  margin: 16px;
  width: calc(100% - 32px);
}

@media (min-width: 768px) {
  .grammar-root .topic-groups {
    margin: 24px;
    width: calc(100% - 48px);
  }
}

@media (min-width: 1366px) {
  .grammar-root .topic-groups {
    width: 1080px;
    margin: 0 auto;
  }
}

.grammar-root .topic-line {
  display: flex;
  gap: 16px;
  width: max-content;
}

.grammar-root .topic-line.animate-right {
  animation: grammar-slide-right-to-left 40s linear infinite;
}

.grammar-root .topic-line.animate-left {
  animation: grammar-slide-left-to-right 40s linear infinite;
}

.grammar-root .topic-line.line-2 {
  margin-left: -320px;
}

@keyframes grammar-slide-right-to-left {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

@keyframes grammar-slide-left-to-right {
  from {
    transform: translateX(-50%);
  }
  to {
    transform: translateX(0);
  }
}

.grammar-root .topic-groups .gradient-layer {
  position: absolute;
  top: -50px;
  width: 120px;
  height: 256px;
  left: 0;
  background: linear-gradient(90deg, var(--dol2-purple-10) 0%, transparent 100%);
}

.grammar-root .topic-groups .gradient-layer.right {
  left: auto;
  right: 0;
  background: linear-gradient(-90deg, var(--dol2-purple-10) 0%, transparent 100%);
}

/* ChipTopicHero */
.grammar-root .chip-topic-hero {
  background-color: var(--dol-white-100);
  padding: 10px 12px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.grammar-root .chip-topic-hero .media img {
  border-radius: 40px;
  width: 32px;
  height: 32px;
}

.grammar-root .chip-topic-hero .media .empty-state {
  border-radius: 40px;
  width: 32px;
  height: 32px;
  background-color: var(--dol2-gray-10);
}

.grammar-root .chip-topic-hero .text {
  color: var(--dol2-gray-180);
  font-weight: 500;
  font-size: 16px;
  line-height: 24px;
}

/* ─── SectionHomeReasons + CardHomeReason ────────────────────────────────── */

.grammar-root .grammar-reasons {
  background-color: var(--dol-white-100);
  display: flex;
  justify-content: center;
  padding: 40px 16px;
}

@media (min-width: 768px) {
  .grammar-root .grammar-reasons {
    padding: 120px 24px;
  }
}

.grammar-root .grammar-reasons .content {
  width: 100%;
  max-width: 1080px;
  display: flex;
  flex-direction: column;
  align-items: center;
  row-gap: 36px;
}

.grammar-root .grammar-reasons .title-wrapper {
  text-align: center;
  width: fit-content;
}

.grammar-root .grammar-section-title {
  font-weight: 700;
  font-size: 32px;
  line-height: 40px;
  color: var(--dol2-gray-180);
  margin: 0;
}

.grammar-root .grammar-section-title .prefix {
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-reasons .body-wrapper {
  display: flex;
  flex-flow: row wrap;
  gap: 16px;
}

@media (min-width: 768px) {
  .grammar-root .grammar-reasons .body-wrapper {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }
}

.grammar-root .card-home-reason {
  background-color: var(--dol-white-100);
  border: 1px solid var(--dol2-gray-20);
  padding: 20px;
  border-radius: 16px;
  row-gap: 12px;
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  flex: 1 1 280px;
}

.grammar-root .card-home-reason .icon-wrapper {
  width: 44px;
  height: 44px;
  border-radius: 40px;
  background-color: var(--dol2-purple-10);
  color: var(--dol2-purple-100);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 20px;
  font-weight: 800;
}

.grammar-root .card-home-reason .title {
  color: var(--dol2-gray-180);
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

.grammar-root .card-home-reason .description {
  color: var(--dol2-gray-160);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

/* ─── GrammarSectionDivider ──────────────────────────────────────────────── */

.grammar-root .grammar-divider {
  width: 100%;
  margin: 0 auto;
  max-width: 1314px;
  height: 1px;
  background: var(--dol2-gray-20);
}

/* ─── SectionHomeTheory (+Exercise) ──────────────────────────────────────── */

.grammar-root .section-home-theory {
  row-gap: 16px;
  padding: 40px 16px;
}

@media (min-width: 768px) {
  .grammar-root .section-home-theory {
    row-gap: 32px;
    padding: 120px 24px;
  }
}

.grammar-root .section-home-theory .header-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  row-gap: 12px;
}

.grammar-root .section-home-theory .description {
  color: var(--dol2-gray-160);
  font-size: 14px;
  line-height: 20px;
  margin: 8px 0 0;
}

.grammar-root .section-home-theory .action-wrapper {
  width: max-content;
  height: max-content;
  padding: 16px 0 36px;
}

.grammar-root .section-home-theory .view-all {
  color: var(--dol2-purple-100);
  font-weight: 600;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.grammar-root .section-home-theory .view-all-mobile {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 1px solid var(--dol2-purple-100);
  border-radius: 50%;
  color: var(--dol2-purple-100);
  font-size: 18px;
}

.grammar-root .section-home-theory .body-wrapper {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
}

@media (min-width: 768px) {
  .grammar-root .section-home-theory .view-all-mobile {
    display: none;
  }
  .grammar-root .section-home-theory .body-wrapper {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 32px;
  }
}

@media (max-width: 767px) {
  .grammar-root .section-home-theory .view-all {
    display: none;
  }
}

/* ─── GrammarCardBlog ────────────────────────────────────────────────────── */

.grammar-root .grammar-card-blog {
  display: grid;
  grid-auto-flow: column;
  align-items: flex-start;
  column-gap: 12px;
}

@media (min-width: 768px) {
  .grammar-root .grammar-card-blog {
    column-gap: 16px;
  }
}

@media (min-width: 1024px) {
  .grammar-root .grammar-card-blog {
    column-gap: 24px;
  }
}

.grammar-root .grammar-card-blog.layout-image {
  grid-template-columns: 52px minmax(0, 1fr);
}

@media (min-width: 768px) {
  .grammar-root .grammar-card-blog.layout-image {
    grid-template-columns: 92px minmax(0, 1fr);
  }
}

@media (min-width: 1024px) {
  .grammar-root .grammar-card-blog.layout-image {
    grid-template-columns: 174px minmax(0, 1fr);
  }
}

.grammar-root .grammar-card-blog .image-wrapper img {
  object-fit: cover;
  border-radius: 8px;
  width: 52px;
  aspect-ratio: 1;
}

.grammar-root .grammar-card-blog .image-wrapper.disabled {
  background: var(--dol2-gray-20);
  border-radius: 8px;
  width: 52px;
  aspect-ratio: 1;
}

@media (min-width: 768px) {
  .grammar-root .grammar-card-blog .image-wrapper img,
  .grammar-root .grammar-card-blog .image-wrapper.disabled {
    width: 92px;
  }
}

@media (min-width: 1024px) {
  .grammar-root .grammar-card-blog .image-wrapper img,
  .grammar-root .grammar-card-blog .image-wrapper.disabled {
    width: 174px;
    aspect-ratio: 4 / 3;
  }
}

.grammar-root .grammar-card-blog .main-content {
  background-color: var(--dol-white-100);
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: 12px;
}

.grammar-root .grammar-card-blog .element-date-view {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 4px;
  color: var(--dol2-gray-100);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-card-blog .dot-divider {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--dol2-neutral-40);
  display: inline-block;
}

.grammar-root .grammar-card-blog .body-wrapper {
  row-gap: 12px;
  display: grid;
}

.grammar-root .grammar-card-blog .description {
  color: var(--dol2-gray-160);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.grammar-root .grammar-card-blog .status-line {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 8px;
}

.grammar-root .grammar-card-blog a.card-title-link .title {
  color: var(--dol2-gray-180);
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

.grammar-root .grammar-card-blog a.card-title-link:hover .title {
  cursor: pointer;
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-card-blog .title-static {
  color: var(--dol2-gray-100);
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

/* ChipTopicInBlog */
.grammar-root .chip-topic-in-blog {
  width: max-content;
  background-color: var(--dol2-purple-5);
  border: 1px solid var(--dol2-purple-10);
  border-radius: 20px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 2px;
}

.grammar-root .chip-topic-in-blog .media img,
.grammar-root .chip-topic-in-blog .media .empty-state {
  border-radius: 40px;
  width: 24px;
  height: 24px;
}

.grammar-root .chip-topic-in-blog .media .empty-state {
  background-color: var(--dol2-gray-20);
}

.grammar-root .chip-topic-in-blog .text {
  color: var(--dol2-purple-100);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
}

@media (min-width: 768px) {
  .grammar-root .chip-topic-in-blog {
    padding: 4px 12px 4px 4px;
    gap: 8px;
  }
}

/* GrammarReadingStatus */
.grammar-root .grammar-reading-status {
  width: max-content;
  padding: 2px 8px 2px 2px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-reading-status .icon {
  font-size: 16px;
  line-height: 1;
}

.grammar-root .grammar-reading-status.blue {
  border: 1px solid var(--dol2-blue-20);
  color: var(--dol2-blue-100);
}

.grammar-root .grammar-reading-status.green {
  border: 1px solid var(--dol2-green-20);
  color: var(--dol2-green-100);
}

.grammar-root .grammar-reading-status.yellow {
  border: 1px solid var(--dol2-yellow-40);
  color: var(--dol2-yellow-120);
}

@media (min-width: 768px) {
  .grammar-root .grammar-reading-status {
    padding: 4px 10px 4px 4px;
    gap: 8px;
  }
}

/* ─── SectionLessonHero + listing layout ─────────────────────────────────── */

.grammar-root .grammar-lesson-hero {
  background-color: var(--dol2-purple-10);
  display: flex;
  justify-content: center;
  padding: 40px 16px;
}

@media (min-width: 769px) {
  .grammar-root .grammar-lesson-hero {
    padding: 60px 0;
  }
}

.grammar-root .grammar-lesson-hero .text-wrapper {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  gap: 16px;
  text-align: center;
  width: 712px;
}

@media (min-width: 769px) {
  .grammar-root .grammar-lesson-hero .text-wrapper {
    gap: 32px;
  }
}

.grammar-root .grammar-lesson-hero-title {
  font-weight: 700;
  font-size: 32px;
  line-height: 40px;
  color: var(--dol2-gray-180);
  margin: 0;
}

.grammar-root .grammar-lesson-hero-description {
  color: var(--dol2-gray-160);
  font-size: 16px;
  line-height: 24px;
  margin: 0;
}

@media (min-width: 769px) {
  .grammar-root .grammar-lesson-hero-title {
    font-size: 40px;
    line-height: 48px;
  }
  .grammar-root .grammar-lesson-hero-description {
    font-size: 20px;
    line-height: 28px;
  }
}

.grammar-root .grammar-lesson-body {
  background-color: var(--dol-white-100);
}

.grammar-root .grammar-lesson-content {
  display: grid;
  grid-auto-flow: row;
  row-gap: 20px;
  column-gap: 36px;
  padding: 24px 0;
}

@media (min-width: 768px) {
  .grammar-root .grammar-lesson-content {
    grid-auto-flow: column;
    grid-template-columns: 228px minmax(0, 1fr);
    padding: 40px 60px;
  }
}

@media (min-width: 1024px) {
  .grammar-root .grammar-lesson-content {
    max-width: 1080px;
    padding: 40px 0;
    margin: 0 auto;
  }
}

/* SectionLessonSideBar + GrammarSideBarItem */
.grammar-root .grammar-sidebar {
  display: flex;
  gap: 4px;
  overflow: auto;
  scrollbar-width: none;
  padding: 0 16px;
}

.grammar-root .grammar-sidebar::-webkit-scrollbar {
  display: none;
}

@media (min-width: 769px) {
  .grammar-root .grammar-sidebar {
    overflow: revert;
    flex-direction: column;
    row-gap: 8px;
    padding: 0;
  }
}

.grammar-root .grammar-side-bar-item {
  background-color: var(--dol-white-100);
  border-radius: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  width: max-content;
}

.grammar-root .grammar-side-bar-item .media img,
.grammar-root .grammar-side-bar-item .media .empty-state {
  border-radius: 40px;
  width: 24px;
  height: 24px;
}

.grammar-root .grammar-side-bar-item .media .empty-state {
  background-color: var(--dol2-gray-20);
}

.grammar-root .grammar-side-bar-item .text {
  color: var(--dol2-gray-160);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-side-bar-item:hover {
  background-color: var(--dol2-purple-5);
}

.grammar-root .grammar-side-bar-item.selected {
  background-color: var(--dol2-purple-10);
}

.grammar-root .grammar-side-bar-item.selected .text {
  color: var(--dol2-purple-100);
}

@media (min-width: 769px) {
  .grammar-root .grammar-side-bar-item {
    width: 228px;
    padding: 10px 12px 10px 10px;
  }
  .grammar-root .grammar-side-bar-item .media img,
  .grammar-root .grammar-side-bar-item .media .empty-state {
    width: 28px;
    height: 28px;
  }
}

/* SectionLessonListingNotAuthor */
.grammar-root .session-lesson-listing-content {
  row-gap: 24px;
  padding: 0 16px;
  display: grid;
}

.grammar-root .session-lesson-listing-content .listing-title {
  font-weight: 600;
  font-size: 32px;
  line-height: 40px;
  color: var(--dol2-gray-180);
  margin: 0;
}

.grammar-root .session-lesson-listing-content .pagination {
  justify-content: flex-end;
}

/* GrammarLessonList */
.grammar-root .grammar-lesson-list {
  row-gap: 32px;
  display: grid;
}

.grammar-root .grammar-lesson-list .line-wrapper {
  row-gap: 24px;
  display: grid;
}

@media (min-width: 769px) {
  .grammar-root .grammar-lesson-list .line-wrapper {
    row-gap: 32px;
  }
}

.grammar-root .grammar-lesson-list .line-divider {
  height: 1px;
  background: var(--dol2-neutral-20);
  margin-bottom: 24px;
}

/* PaginationPaging (color purple) */
.grammar-root .pagination {
  display: flex;
  gap: 8px;
}

.grammar-root .pagination .pagination-item {
  min-width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: 1px solid var(--dol2-gray-20);
  border-radius: 8px;
  font-size: 14px;
  color: var(--dol2-gray-180);
}

.grammar-root .pagination .pagination-item.active {
  border-color: var(--dol2-purple-100);
  color: var(--dol2-purple-100);
  font-weight: 700;
}

/* EmptyLesson */
.grammar-root .empty-lesson {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  row-gap: 16px;
  padding: 24px 0;
}

.grammar-root .empty-lesson .image-wrapper {
  width: 88px;
  height: 88px;
  border-radius: 16px;
  background: var(--dol2-purple-10);
  display: grid;
  place-items: center;
  color: var(--dol2-purple-100);
  font-size: 32px;
}

.grammar-root .empty-lesson .text {
  color: var(--dol2-gray-100);
  font-size: 14px;
  line-height: 20px;
  text-align: center;
  margin: 0;
}

/* ─── Search result (GrammarLandingSearchPage) ───────────────────────────── */

.grammar-root .grammar-search-page {
  padding: 32px 16px;
}

@media (min-width: 769px) {
  .grammar-root .grammar-search-page {
    padding: 40px 0;
    margin: 0 auto;
  }
}

.grammar-root .grammar-search-found {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 16px;
  padding: 0 16px;
}

@media (min-width: 769px) {
  .grammar-root .grammar-search-found {
    width: 640px;
    padding: 0;
    margin: 0 auto;
    row-gap: 24px;
  }
}

.grammar-root .grammar-search-found .result-count {
  color: var(--dol2-gray-100);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.grammar-root .grammar-search-found .result-count b {
  color: var(--dol2-gray-180);
  font-weight: 600;
}

.grammar-root .grammar-search-notfound {
  padding: 140px 16px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  row-gap: 16px;
}

.grammar-root .grammar-search-notfound .image-wrapper {
  width: 180px;
  height: 180px;
  border-radius: 16px;
  background: var(--dol2-purple-10);
  display: grid;
  place-items: center;
  color: var(--dol2-purple-100);
  font-size: 56px;
}

.grammar-root .grammar-search-notfound .content {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  row-gap: 16px;
}

.grammar-root .grammar-search-notfound .title {
  color: var(--dol2-gray-160);
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

.grammar-root .grammar-search-notfound .description {
  color: var(--dol2-gray-120);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.grammar-root .grammar-search-notfound .list {
  row-gap: 16px;
  display: grid;
  text-align: left;
}

.grammar-root .grammar-search-notfound .item-link {
  display: grid;
  grid-template-columns: 20px auto;
  row-gap: 4px;
  color: var(--dol2-purple-100);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-search-notfound .item-link:hover .text {
  border-bottom: 1px solid var(--dol2-purple-100);
  width: fit-content;
}

/* ─── Bài grammar (BLOG_GRAMMAR_THEORY detail essentials) ────────────────── */

.grammar-root .grammar-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  padding: 24px 16px 64px;
  row-gap: 24px;
}

@media (min-width: 1024px) {
  .grammar-root .grammar-detail {
    max-width: 1080px;
    margin: 0 auto;
    padding: 40px 0 64px;
    grid-template-columns: minmax(0, 1fr) 320px;
    column-gap: 48px;
  }
}

.grammar-root .grammar-detail .breadcrumb {
  grid-column: 1 / -1;
  display: flex;
  flex-flow: row wrap;
  gap: 8px;
  color: var(--dol2-gray-100);
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-detail .breadcrumb a {
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-detail .element-author-top {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 12px;
}

.grammar-root .grammar-detail .author-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--dol2-purple-10);
  color: var(--dol2-purple-100);
  display: grid;
  place-items: center;
  font-weight: 800;
}

.grammar-root .grammar-detail .author-name {
  color: var(--dol2-gray-180);
  font-weight: 600;
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-detail .author-meta {
  color: var(--dol2-gray-100);
  font-size: 14px;
  line-height: 20px;
}

.grammar-root .grammar-detail-title {
  font-weight: 700;
  font-size: 32px;
  line-height: 40px;
  color: var(--dol2-gray-180);
  margin: 0;
}

@media (min-width: 768px) {
  .grammar-root .grammar-detail-title {
    font-size: 40px;
    line-height: 48px;
  }
}

.grammar-root .grammar-detail-body {
  display: grid;
  row-gap: 16px;
}

.grammar-root .grammar-detail-body p {
  color: var(--dol2-gray-160);
  font-size: 16px;
  line-height: 28px;
  margin: 0;
}

.grammar-root .grammar-detail-body h2 {
  color: var(--dol2-gray-180);
  font-size: 24px;
  line-height: 32px;
  margin: 8px 0 0;
}

.grammar-root .grammar-detail .author-bottom {
  border: 1px solid var(--dol2-gray-20);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  gap: 12px;
  align-items: center;
}

.grammar-root .grammar-detail .author-bottom .name {
  color: var(--dol2-gray-180);
  font-weight: 600;
  font-size: 16px;
  line-height: 24px;
  margin: 0;
}

.grammar-root .grammar-detail .author-bottom .short-description {
  color: var(--dol2-gray-160);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.grammar-root .grammar-related-section {
  grid-column: 1 / -1;
  display: grid;
  row-gap: 24px;
}

.grammar-root .grammar-related-section .related-title {
  color: var(--dol2-gray-180);
  font-weight: 700;
  font-size: 20px;
  line-height: 28px;
  letter-spacing: 0.04em;
  margin: 0;
}

.grammar-root .grammar-related-section .related-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
}

@media (min-width: 768px) {
  .grammar-root .grammar-related-section .related-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.grammar-root .grammar-related-section .view-more {
  width: max-content;
  border: 1px solid var(--dol2-purple-100);
  color: var(--dol2-purple-100);
  border-radius: 8px;
  padding: 8px 16px;
  font-weight: 600;
  font-size: 14px;
}

/* ─── GrammarLandingPageFooterLayout (SharedFooterStylesV2) ──────────────── */

.grammar-root .grammar-footer {
  background-color: var(--dol-black-100);
  color: var(--dol-white-100);
}

.grammar-root .grammar-footer .responsive-section {
  width: 100%;
  padding: 40px 16px 32px;
}

.grammar-root .grammar-footer .brand-logo-footer {
  margin-bottom: 32px;
}

.grammar-root .grammar-footer #footer-three-column {
  display: grid;
  row-gap: 16px;
  border-bottom: 1px solid var(--dol2-gray-100);
  padding-bottom: 40px;
}

.grammar-root .grammar-footer .column {
  border-bottom: 1px solid var(--dol2-gray-100);
  padding-bottom: 16px;
}

.grammar-root .grammar-footer .column > .header {
  color: var(--dol2-gray-100);
  margin-bottom: 16px;
}

.grammar-root .grammar-footer .column > .header > .header-content {
  display: grid;
  gap: 8px;
}

.grammar-root .grammar-footer .column-main p {
  margin: 0;
  font-size: 14px;
}

.grammar-root .grammar-footer .my-link {
  color: var(--dol-white-100);
}

.grammar-root .grammar-footer .column-main .follow-label {
  margin: 16px 0 8px;
  font-weight: 700;
}

.grammar-root .grammar-footer .column > .title {
  color: var(--dol2-gray-100);
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 700;
}

.grammar-root .grammar-footer .link-list {
  display: grid;
  row-gap: 8px;
}

.grammar-root .grammar-footer .link-list > * {
  color: var(--dol-white-100);
  font-size: 14px;
}

.grammar-root .grammar-footer .link-list > *:hover {
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-footer .footer {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, 40px);
  margin-bottom: 24px;
}

.grammar-root .grammar-footer .btn-icon {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  background-color: var(--dol-black-80);
  color: var(--dol2-gray-100);
  border-radius: 50%;
  font-size: 16px;
  font-weight: 800;
}

.grammar-root .grammar-footer .footer-copy-right {
  padding: 32px 0;
  color: var(--dol2-gray-100);
  display: grid;
  gap: 16px;
  align-items: center;
  justify-content: start;
  font-size: 14px;
}

.grammar-root .grammar-footer .footer-copy-right a {
  color: var(--dol2-gray-100);
}

.grammar-root .grammar-footer .footer-copy-right a:hover {
  color: var(--dol2-purple-100);
}

.grammar-root .grammar-footer .links {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: max-content;
  gap: 8px;
}

@media (min-width: 540px) {
  .grammar-root .grammar-footer .responsive-section {
    padding: 40px 32px 32px;
  }
}

@media (min-width: 768px) {
  .grammar-root .grammar-footer #footer-three-column {
    column-gap: 40px;
    grid-auto-flow: column;
    justify-content: space-between;
    grid-template-columns: minmax(0, 1fr) 436px;
  }
  .grammar-root .grammar-footer .column {
    border-bottom: none;
    padding-bottom: 0;
  }
  .grammar-root .grammar-footer .column-middle-n-right {
    display: grid;
    column-gap: 16px;
    grid-template-columns: 216px 1fr;
    justify-content: space-between;
    row-gap: 16px;
  }
  .grammar-root .grammar-footer .footer-copy-right {
    grid-auto-flow: column;
    justify-content: space-between;
  }
}

@media (min-width: 1128px) {
  .grammar-root .grammar-footer .responsive-section {
    padding: 40px 0 32px;
    width: 1080px;
    margin: 0 auto;
  }
}
`;
