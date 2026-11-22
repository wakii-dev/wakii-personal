// lib/dictionary-styles.ts — stylesheet site dictionary (port styled-components
// doltech DictionaryLayout/DictionarySearchHeaderBig/DictionaryNewWordDiscovery/
// DictionaryHighlights/DictionaryAdvantages/SearchResultList/CardSearchResult/
// SearchEmptyResult/InlineSearchWithAutocomplete/SharedFooterDictionary + shadows).
// Scoped dưới .dictionary-root — không leak sang blog/shell. Mọi màu qua
// var(--dol-*) (lib/theme.ts) + var(--dol2-*) (lib/theme-v2.ts). Breakpoints
// fromScreen(540/744/776/964/1024/1144/1280) → media queries tương ứng.
export const dictionaryCss = String.raw`
.dictionary-root {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  width: 100%;
  color: var(--dol-black-100);
  font-family: var(--dol-font-family);
  background: var(--dol-white-100);
}

.dictionary-root a {
  text-decoration: none;
  color: inherit;
}

.dictionary-root img {
  max-width: 100%;
  display: block;
}

/* ─── DictionaryLayoutHeader (topbar 64px fixed + fake) ─────────────────── */

.dictionary-root .dictionary-topbar-fake,
.dictionary-root .dictionary-topbar {
  height: 64px;
  min-height: 64px;
  max-height: 64px;
  display: grid;
  align-items: center;
}

.dictionary-root .dictionary-topbar {
  z-index: 10;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  background-color: var(--dol-white-100);
  box-shadow: 0 1px 4px var(--dol-black-shadow-4);
  display: flex;
  justify-content: space-between;
}

.dictionary-root .dictionary-topbar .nav-list {
  display: none;
  width: 100%;
  justify-content: center;
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}

.dictionary-root .dictionary-topbar-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 16px;
  padding-right: 16px;
}

.dictionary-root .dictionary-logo {
  font-weight: 900;
  font-size: 20px;
  letter-spacing: -0.02em;
  white-space: nowrap;
  color: var(--dol-primary-100);
}

.dictionary-root .dictionary-logo .logo-highlight {
  color: var(--dol2-blue-120);
}

.dictionary-root .btn-sidebar {
  display: flex;
  border: none;
  background: transparent;
  font-size: 20px;
  cursor: pointer;
  padding: 4px 8px;
  color: var(--dol-black-100);
}

.dictionary-root .mobile-icon {
  display: block;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-topbar-wrapper {
    padding-left: 32px;
    padding-right: 32px;
  }
}

@media (min-width: 1280px) {
  .dictionary-root .dictionary-topbar {
    padding: 0 24px;
  }
  .dictionary-root .dictionary-topbar .nav-list {
    display: flex;
  }
  .dictionary-root .mobile-icon {
    display: none;
  }
}

.dictionary-root .nav-list {
  gap: 40px;
  align-items: center;
  height: 100%;
}

.dictionary-root .nav-list .nav-item {
  position: relative;
  color: var(--dol-black-100);
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.dictionary-root .nav-list .nav-item .indicator {
  opacity: 0;
  height: 2px;
  width: 100%;
  transition: opacity 0.2s ease;
  background-color: var(--dol-primary-100);
  position: absolute;
  bottom: 0;
}

.dictionary-root .nav-list .nav-item:hover .indicator,
.dictionary-root .nav-list .nav-item.active .indicator {
  opacity: 1;
}

/* ─── DictionaryLayout body ──────────────────────────────────────────────── */

.dictionary-root .dictionary-body {
  width: 100%;
}

.dictionary-root .dictionary-body .responsive-section {
  width: 100%;
  padding-left: 16px;
  padding-right: 16px;
  margin: 0 auto;
}

@media (min-width: 458px) {
  .dictionary-root .dictionary-body .responsive-section {
    width: 425px;
    padding-left: 0;
    padding-right: 0;
  }
}

@media (min-width: 776px) {
  .dictionary-root .dictionary-body .responsive-section {
    width: 712px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-body .responsive-section {
    width: 1080px;
  }
}

/* ─── DictionarySearchHeaderBig (hero) ───────────────────────────────────── */

.dictionary-root .dictionary-hero {
  position: relative;
  padding-top: 64px;
  padding-bottom: 36px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  white-space: pre-wrap;
  background-color: var(--dol2-light-gray-80);
  background-repeat: no-repeat;
  background-size: 640px 300px;
  background-position: top;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-hero {
    background-size: 1512px 436px;
    padding-top: 120px;
    padding-bottom: 64px;
  }
}

@media (min-width: 1366px) {
  .dictionary-root .dictionary-hero {
    background-size: 110% auto;
  }
}

.dictionary-root .dictionary-hero .header-content {
  width: 100%;
  margin: 0 auto;
  position: relative;
  z-index: 1;
  text-align: center;
  display: grid;
  gap: 12px;
  grid-auto-rows: max-content;
  grid-template-columns: minmax(0, 1fr);
  padding-left: 16px;
  padding-right: 16px;
}

.dictionary-root .header-content-title {
  font-weight: 700;
  font-size: 40px;
  line-height: 48px;
  color: var(--dol-black-100);
  margin: 0;
}

.dictionary-root .header-content-title .highlight {
  color: var(--dol-primary-100);
}

.dictionary-root .header-content-description {
  font-weight: 400;
  font-size: 14px;
  line-height: 20px;
  width: 100%;
  color: var(--dol-black-80);
  margin: 0;
}

.dictionary-root .dictionary-hero .search-container {
  margin-top: 12px;
  padding: 4px;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-hero .header-content {
    padding-left: 32px;
    padding-right: 32px;
    gap: 24px;
  }
  .dictionary-root .header-content-title {
    font-size: 56px;
    line-height: 68px;
  }
  .dictionary-root .header-content-description {
    font-size: 18px;
    line-height: 28px;
  }
  .dictionary-root .dictionary-hero .search-container {
    margin-top: 28px;
  }
}

@media (min-width: 903px) {
  .dictionary-root .dictionary-hero .header-content {
    width: 840px;
    padding-left: 0;
    padding-right: 0;
  }
}

/* ─── DictionarySearchHeaderSmall (trang kết quả) ────────────────────────── */

.dictionary-root .dictionary-search-header {
  position: relative;
  display: grid;
  place-items: center;
  white-space: pre-wrap;
  background-color: var(--dol2-light-gray-80);
  background-repeat: no-repeat;
  background-size: 600px 100%;
  background-position: top;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-search-header {
    background-size: 750px 100%;
  }
}

@media (min-width: 776px) {
  .dictionary-root .dictionary-search-header {
    background-size: 1366px 100%;
  }
}

@media (min-width: 1366px) {
  .dictionary-root .dictionary-search-header {
    background-size: 100% auto;
  }
}

.dictionary-root .dictionary-search-header .header-content {
  margin: 0 auto;
  width: 100%;
  padding: 32px 16px 20px;
  position: relative;
  z-index: 1;
  text-align: center;
  display: grid;
  grid-auto-rows: max-content;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 20px;
}

.dictionary-root .dictionary-search-header .header-content-title {
  font-weight: 700;
  font-size: 40px;
  line-height: 48px;
  color: var(--dol-black-100);
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-search-header .header-content {
    padding-left: 32px;
    padding-right: 32px;
  }
}

@media (min-width: 776px) {
  .dictionary-root .dictionary-search-header .header-content {
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 44px;
    width: 100%;
    padding: 32px;
    min-height: 124px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-search-header .header-content {
    padding: 32px 0;
    width: 1080px;
  }
}

/* ─── InlineSearchWithAutocomplete ───────────────────────────────────────── */

.dictionary-root .inline-search-container {
  display: flex;
  justify-content: center;
  position: relative;
  border-radius: 12px;
  padding: 4px;
}

.dictionary-root .inline-search-container .search-wrapper {
  position: relative;
  width: 100%;
  border-radius: 12px;
  border: 2px solid var(--dol2-blue-100);
}

.dictionary-root .inline-search-container.focused {
  background-color: var(--dol2-blue-20);
}

.dictionary-root .inline-search-container.focused .search-wrapper {
  border-color: var(--dol2-blue-100);
}

.dictionary-root .inline-search-input {
  outline: none;
  border: none;
  min-height: 44px;
  width: 100%;
  background: var(--dol-white-100);
  padding: 8px 12px;
  border-radius: 12px;
  box-shadow: none;
  font-family: inherit;
  font-size: 14px;
  line-height: 20px;
  font-weight: 400;
  color: var(--dol-black-100);
}

.dictionary-root .inline-search-input::placeholder {
  color: var(--dol2-black-40);
  font-size: 14px;
  line-height: 20px;
  font-weight: 400;
}

@media (min-width: 540px) {
  .dictionary-root .inline-search-input,
  .dictionary-root .inline-search-input::placeholder {
    font-size: 18px;
    line-height: 28px;
  }
}

.dictionary-root .inline-search-suffix {
  position: absolute;
  right: 12px;
  top: 12px;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: max-content;
  align-items: center;
  gap: 8px;
  line-height: 0;
}

.dictionary-root .inline-search-clear {
  border: none;
  background: transparent;
  cursor: pointer;
  padding: 0;
  font-size: 16px;
  line-height: 1;
  color: var(--dol2-black-60);
  width: 28px;
  height: 28px;
  border-radius: 6px;
}

.dictionary-root .inline-search-icon {
  font-size: 20px;
  color: var(--dol2-blue-120);
}

.dictionary-root .search-popup {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  background-color: var(--dol-white-100);
  position: absolute;
  width: 100%;
  text-align: left;
  padding-top: 8px;
  padding-bottom: 8px;
  left: 0;
  top: 52px;
  z-index: 1;
  border: 1px solid var(--dol2-neutral-20);
  box-shadow: 0 4px 12px var(--dol-black-shadow-4);
  border-radius: 8px;
}

.dictionary-root .search-popup a:hover {
  background: var(--dol-gray-10);
}

.dictionary-root .search-popup .search-item {
  padding: 10px 16px;
  color: var(--dol-black-100);
  font-size: 14px;
}

.dictionary-root .search-popup .search-item em {
  font-weight: bold;
  font-style: normal;
}

/* ─── DictionaryNewWordDiscovery ─────────────────────────────────────────── */

.dictionary-root .dictionary-new-word-discovery {
  padding: 32px 16px;
  margin: 0 auto;
  width: 100%;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-new-word-discovery {
    padding: 100px 32px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-new-word-discovery {
    width: 1080px;
    padding-left: 0;
    padding-right: 0;
  }
}

.dictionary-root .dictionary-new-word-discovery .content-wrapper {
  display: grid;
  grid-auto-rows: max-content;
  gap: 40px;
}

.dictionary-root .dictionary-new-word-discovery .section-title {
  text-align: center;
  font-weight: 700;
  font-size: 24px;
  line-height: 32px;
  margin: 0;
}

.dictionary-root .dictionary-new-word-discovery .list-words {
  display: grid;
  grid-template-columns: 1fr;
  justify-content: center;
  gap: 16px;
}

@media (min-width: 744px) {
  .dictionary-root .dictionary-new-word-discovery .list-words {
    grid-template-columns: repeat(2, 1fr);
    gap: 24px;
  }
  .dictionary-root .dictionary-new-word-discovery .section-title {
    font-size: 32px;
    line-height: 40px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-new-word-discovery .list-words {
    grid-template-columns: repeat(3, 1fr);
  }
}

.dictionary-root .word-card {
  padding: 16px;
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 16px;
  align-items: center;
  border-radius: 12px;
  background-color: var(--dol2-light-gray-60);
}

.dictionary-root .word-card .image-wrapper {
  width: 84px;
  border-radius: 8px;
  overflow: hidden;
  aspect-ratio: 1;
  background: var(--dol2-blue-10);
  display: grid;
  place-items: center;
  color: var(--dol2-blue-120);
  font-weight: 800;
  font-size: 28px;
}

.dictionary-root .word-card .info-wrapper {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
}

.dictionary-root .word-card .txt-vi {
  font-weight: 700;
  font-size: 14px;
  line-height: 20px;
  color: var(--dol-black-100);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dictionary-root .word-card .txt-en {
  font-weight: 400;
  font-size: 14px;
  line-height: 20px;
  color: var(--dol2-black-60);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (min-width: 540px) {
  .dictionary-root .word-card .txt-vi,
  .dictionary-root .word-card .txt-en {
    font-size: 18px;
    line-height: 28px;
  }
}

/* ─── DictionaryHighlights ───────────────────────────────────────────────── */

.dictionary-root .dictionary-highlights {
  background-color: var(--dol2-blue-120);
  padding: 32px 15.5px;
  display: grid;
  place-items: center;
  position: relative;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-highlights {
    padding: 0 32px;
    min-height: 280px;
  }
}

.dictionary-root .dictionary-highlights .content-wrapper {
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  align-items: center;
  text-align: center;
  gap: 24px;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-highlights .content-wrapper {
    gap: 32px;
  }
}

@media (min-width: 964px) {
  .dictionary-root .dictionary-highlights .content-wrapper {
    text-align: left;
    gap: 92px;
    grid-template-columns: minmax(0, 1fr) 510px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-highlights .content-wrapper {
    width: 1080px;
  }
}

.dictionary-root .dictionary-highlights .txt-proud {
  color: var(--dol-white-100);
  font-weight: 700;
  font-size: 24px;
  line-height: 32px;
  margin: 0;
}

.dictionary-root .dictionary-highlights .list-highlight {
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: 1fr max-content 1fr max-content 1fr;
  gap: 8px;
  align-items: center;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-highlights .list-highlight {
    gap: 24px;
  }
}

.dictionary-root .dictionary-highlights .highlight-item {
  display: grid;
  gap: 8px;
  text-align: center;
}

.dictionary-root .dictionary-highlights .highlight-item .title {
  color: var(--dol-white-100);
  font-weight: 600;
  font-size: 20px;
  line-height: 28px;
  margin: 0;
}

.dictionary-root .dictionary-highlights .highlight-item .description {
  color: var(--dol2-white-80);
  font-weight: 500;
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-highlights .txt-proud {
    font-size: 32px;
    line-height: 40px;
  }
  .dictionary-root .dictionary-highlights .highlight-item .title {
    font-size: 28px;
    line-height: 36px;
  }
  .dictionary-root .dictionary-highlights .highlight-item .description {
    font-size: 20px;
    line-height: 28px;
  }
}

.dictionary-root .highlight-separator {
  width: 1px;
  height: 48px;
  background: var(--dol2-white-20);
}

/* ─── DictionaryAdvantages ───────────────────────────────────────────────── */

.dictionary-root .dictionary-advantages {
  padding: 32px 16px;
  display: grid;
  gap: 64px;
  grid-auto-rows: max-content;
  margin: 0 auto;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-advantages {
    padding: 100px 32px;
    gap: 80px;
  }
}

@media (min-width: 744px) {
  .dictionary-root .dictionary-advantages {
    gap: 100px;
  }
}

@media (min-width: 1144px) {
  .dictionary-root .dictionary-advantages {
    padding-left: 0;
    padding-right: 0;
    width: 1080px;
  }
}

.dictionary-root .dictionary-advantages .col-one {
  display: grid;
  grid-auto-rows: max-content;
  gap: 12px;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-advantages .col-one {
    gap: 20px;
  }
}

.dictionary-root .dictionary-advantages .txt-then-img,
.dictionary-root .dictionary-advantages .img-then-txt {
  display: grid;
  align-items: center;
  gap: 4px;
}

.dictionary-root .dictionary-advantages .txt-then-img > *:first-child,
.dictionary-root .dictionary-advantages .img-then-txt > *:first-child {
  order: 2;
}

.dictionary-root .dictionary-advantages .txt-then-img > *:nth-child(2),
.dictionary-root .dictionary-advantages .img-then-txt > *:nth-child(2) {
  order: 1;
}

@media (min-width: 744px) {
  .dictionary-root .dictionary-advantages .txt-then-img {
    grid-template-columns: 320px minmax(0, 1fr);
    gap: 60px;
  }
  .dictionary-root .dictionary-advantages .txt-then-img > *:first-child {
    order: 1;
  }
  .dictionary-root .dictionary-advantages .txt-then-img > *:nth-child(2) {
    order: 2;
  }
  .dictionary-root .dictionary-advantages .img-then-txt {
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 60px;
  }
}

@media (min-width: 964px) {
  .dictionary-root .dictionary-advantages .txt-then-img {
    grid-template-columns: minmax(0, 1fr) 520px;
  }
  .dictionary-root .dictionary-advantages .img-then-txt {
    grid-template-columns: 520px minmax(0, 1fr);
  }
}

.dictionary-root .dictionary-advantages .advantage-title {
  font-weight: 700;
  font-size: 24px;
  line-height: 32px;
  color: var(--dol-black-100);
  margin: 0;
}

.dictionary-root .dictionary-advantages .advantage-description {
  font-weight: 400;
  font-size: 14px;
  line-height: 20px;
  color: var(--dol-black-80);
  margin: 0;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-advantages .advantage-title {
    font-size: 32px;
    line-height: 40px;
  }
  .dictionary-root .dictionary-advantages .advantage-description {
    font-size: 18px;
    line-height: 28px;
  }
}

.dictionary-root .dictionary-advantages .image-wrapper {
  margin: 0 auto;
  position: relative;
  height: 230px;
  width: 300px;
  border-radius: 12px;
  background: var(--dol2-blue-10);
  display: grid;
  place-items: center;
  color: var(--dol2-blue-120);
  font-size: 44px;
  font-weight: 800;
}

@media (min-width: 744px) {
  .dictionary-root .dictionary-advantages .image-wrapper {
    width: 100%;
    max-width: 520px;
    height: auto;
    aspect-ratio: 300 / 230;
  }
}

/* ─── SearchResultList + CardSearchResult + SearchEmptyResult ────────────── */

.dictionary-root .search-result-module {
  display: block;
}

.dictionary-root .search-result-list {
  padding: 32px 16px 64px;
}

.dictionary-root .search-empty-result {
  padding: 32px 16px 64px;
}

@media (min-width: 540px) {
  .dictionary-root .search-result-list,
  .dictionary-root .search-empty-result {
    padding: 32px 32px 64px;
  }
}

@media (min-width: 776px) {
  .dictionary-root .search-result-list,
  .dictionary-root .search-empty-result {
    padding: 32px 0 64px;
  }
}

.dictionary-root .search-result-list .search-wrapper {
  display: grid;
  grid-auto-rows: max-content;
  gap: 24px;
  margin: 0 auto;
}

@media (min-width: 540px) {
  .dictionary-root .search-result-list .search-wrapper {
    gap: 32px;
  }
}

@media (min-width: 776px) {
  .dictionary-root .search-result-list .search-wrapper {
    width: 712px;
  }
}

.dictionary-root .txt-search-result {
  color: var(--dol2-black-60);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.dictionary-root .txt-search-result b {
  color: var(--dol-black-100);
}

@media (min-width: 540px) {
  .dictionary-root .txt-search-result {
    font-size: 18px;
    line-height: 28px;
  }
}

.dictionary-root .search-result-list .list {
  display: grid;
  grid-auto-rows: max-content;
  gap: 24px;
}

@media (min-width: 540px) {
  .dictionary-root .search-result-list .list {
    gap: 32px;
  }
}

.dictionary-root .card-search-result .card-content {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 8px;
}

@media (min-width: 540px) {
  .dictionary-root .card-search-result .card-content {
    gap: 12px;
  }
}

.dictionary-root .card-search-result .image-wrapper {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--dol2-blue-10);
  display: grid;
  place-items: center;
  color: var(--dol2-blue-120);
  font-weight: 800;
  font-size: 22px;
}

@media (min-width: 540px) {
  .dictionary-root .card-search-result .image-wrapper {
    width: 72px;
    height: 72px;
  }
}

.dictionary-root .card-search-result .info-wrapper {
  display: grid;
  grid-auto-rows: max-content;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}

.dictionary-root .card-search-result a .title {
  color: var(--dol-black-100);
  font-weight: 600;
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.dictionary-root .card-search-result a .title:hover {
  text-decoration: underline;
}

.dictionary-root .card-search-result .description {
  color: var(--dol2-black-60);
  font-size: 12px;
  line-height: 20px;
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (min-width: 540px) {
  .dictionary-root .card-search-result a .title {
    font-size: 18px;
    line-height: 28px;
  }
  .dictionary-root .card-search-result .description {
    font-size: 14px;
  }
}

.dictionary-root .card-search-result em {
  background-color: var(--dol2-blue-10);
  font-style: normal;
}

.dictionary-root .search-empty-result .search-wrapper {
  margin: 0 auto;
  text-align: center;
  display: grid;
  gap: 40px;
  place-items: center;
}

@media (min-width: 540px) {
  .dictionary-root .search-empty-result .search-wrapper {
    margin-bottom: 168px;
    gap: 100px;
  }
}

@media (min-width: 776px) {
  .dictionary-root .search-empty-result .search-wrapper {
    margin-bottom: 200px;
    width: 712px;
  }
}

.dictionary-root .search-empty-result .text {
  color: var(--dol2-black-60);
  font-size: 14px;
  line-height: 20px;
  margin: 0;
}

.dictionary-root .search-empty-result .text b {
  color: var(--dol-black-100);
}

.dictionary-root .search-empty-result .image-wrapper {
  width: 60vw;
  min-width: 228px;
  max-width: 300px;
  aspect-ratio: 228 / 168;
  border-radius: 12px;
  background: var(--dol2-blue-10);
  display: grid;
  place-items: center;
  color: var(--dol2-blue-120);
  font-size: 48px;
}

@media (min-width: 540px) {
  .dictionary-root .search-empty-result .text {
    font-size: 18px;
    line-height: 28px;
  }
  .dictionary-root .search-empty-result .image-wrapper {
    width: 300px;
  }
}

/* ─── SharedFooterDictionary (SharedFooterStylesV2) ──────────────────────── */

.dictionary-root .dictionary-footer {
  background-color: var(--dol-black-100);
  color: var(--dol-white-100);
}

.dictionary-root .dictionary-footer .responsive-section {
  width: 100%;
  padding: 40px 16px 32px;
}

.dictionary-root .dictionary-footer .brand-logo-footer {
  margin-bottom: 32px;
}

.dictionary-root .dictionary-footer #footer-three-column {
  display: grid;
  row-gap: 16px;
  border-bottom: 1px solid var(--dol2-gray-100);
  padding-bottom: 40px;
}

.dictionary-root .dictionary-footer .column {
  border-bottom: 1px solid var(--dol2-gray-100);
  padding-bottom: 16px;
}

.dictionary-root .dictionary-footer .column > .header {
  color: var(--dol2-gray-100);
  margin-bottom: 16px;
}

.dictionary-root .dictionary-footer .column > .header > .header-content {
  display: grid;
  gap: 8px;
}

.dictionary-root .dictionary-footer .column-main p {
  margin: 0;
  font-size: 14px;
}

.dictionary-root .dictionary-footer .my-link {
  color: var(--dol-white-100);
}

.dictionary-root .dictionary-footer .column-main .follow-label {
  margin: 16px 0 8px;
  font-weight: 700;
}

.dictionary-root .dictionary-footer .column > .title {
  color: var(--dol2-gray-100);
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 700;
}

.dictionary-root .dictionary-footer .link-list {
  display: grid;
  row-gap: 8px;
}

.dictionary-root .dictionary-footer .link-list > * {
  color: var(--dol-white-100);
  font-size: 14px;
}

.dictionary-root .dictionary-footer .link-list > *:hover {
  color: var(--dol2-blue-100);
}

.dictionary-root .dictionary-footer .footer {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, 40px);
  margin-bottom: 24px;
}

.dictionary-root .dictionary-footer .btn-icon {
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

.dictionary-root .dictionary-footer .footer-copy-right {
  padding: 32px 0;
  color: var(--dol2-gray-100);
  display: grid;
  gap: 16px;
  align-items: center;
  justify-content: start;
  font-size: 14px;
}

.dictionary-root .dictionary-footer .footer-copy-right a {
  color: var(--dol2-gray-100);
}

.dictionary-root .dictionary-footer .footer-copy-right a:hover {
  color: var(--dol-primary-100);
}

.dictionary-root .dictionary-footer .links {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: max-content;
  gap: 8px;
}

@media (min-width: 540px) {
  .dictionary-root .dictionary-footer .responsive-section {
    padding: 40px 32px 32px;
  }
}

@media (min-width: 768px) {
  .dictionary-root .dictionary-footer #footer-three-column {
    column-gap: 40px;
    grid-auto-flow: column;
    justify-content: space-between;
    grid-template-columns: minmax(0, 1fr) 436px;
  }
  .dictionary-root .dictionary-footer .column {
    border-bottom: none;
    padding-bottom: 0;
  }
  .dictionary-root .dictionary-footer .column-middle-n-right {
    display: grid;
    column-gap: 16px;
    grid-template-columns: 216px 1fr;
    justify-content: space-between;
    row-gap: 16px;
  }
  .dictionary-root .dictionary-footer .footer-copy-right {
    grid-auto-flow: column;
    justify-content: space-between;
  }
}

@media (min-width: 1128px) {
  .dictionary-root .dictionary-footer .responsive-section {
    padding: 40px 0 32px;
    width: 1080px;
    margin: 0 auto;
  }
}
`;
