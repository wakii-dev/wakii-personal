// Utils — port doltech date/format helpers (display-only, không dependency mới):
//   libs/utils/src/lib/date.ts (secondsToShortTimeString · secondsToHm · getLastActiveFormat · formatDate)
//   libs/modules/src/lib/course/assignment/common-modules/ta-utils.ts (getPeriodTime)
// Format giữ nguyên doltech: DATE_TIME_FORMAT_6 'HH:mm, MMM DD, yyyy' ·
// DATE_TIME_FORMAT_2 'HH:mm, DD/MM/YYYY' (moment tokens — thay bằng thủ công).

const MONTHS_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** formatDate(iso, DATE_TIME_FORMAT_6) — 'HH:mm, MMM DD, yyyy' (vd '09:24, Oct 27, 2026'). */
export function formatDateTime6(iso?: string | null): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}, ${MONTHS_ABBR[d.getMonth()]} ${pad2(
    d.getDate(),
  )}, ${d.getFullYear()}`;
}

/** formatDate(iso, DATE_TIME_FORMAT_2) — 'HH:mm, DD/MM/YYYY' (cell 'ngày mở / hết hạn'). */
export function formatDateTime2(iso?: string | null): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}, ${pad2(d.getDate())}/${pad2(
    d.getMonth() + 1,
  )}/${d.getFullYear()}`;
}

/** secondsToShortTimeString port verbatim — '3d 4h' / '5h 20m' / '12m 30s'. */
export function secondsToShortTimeString(seconds: number): string {
  const roundSeconds = Math.round(seconds);
  const minutes = Math.floor(roundSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(weeks / 4);
  const years = Math.floor(months / 12);
  if (years > 0) {
    return `${years}y ${months % 12 > 0 ? `${months % 12}mo` : ''}`;
  }
  if (months > 0) {
    return `${months}mo ${weeks % 4 > 0 ? `${weeks % 4}w` : ''}`;
  }
  if (weeks > 0) {
    return `${weeks}w ${days % 7 > 0 ? `${days % 7}d` : ''}`;
  }
  if (days > 0) {
    return `${days}d ${hours % 24 > 0 ? `${hours % 24}h` : ''}`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes % 60 > 0 ? `${minutes % 60}m` : ''}`;
  }
  if (minutes > 0) {
    return `${minutes}m ${roundSeconds % 60}s`;
  }
  return `${roundSeconds}s`;
}

/** secondsToHm port — '1h20m' / '45m' / '0h' (overview trend — dùng cell Time TB). */
export function secondsToHm(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const hDisplay = h > 0 ? `${h}h` : '';
  const mDisplay = m > 0 ? `${m}m` : '';
  if (hDisplay === '' && mDisplay === '') {
    return '0h';
  }
  return hDisplay + mDisplay;
}

/** getPeriodTime port — message time-ago + highlight khi quá 1 ngày (accent). */
export function getPeriodTime(time?: string | null): { message: string; shouldHightLight: boolean } {
  if (!time) {
    return { message: '', shouldHightLight: false };
  }
  const diffMs = Date.now() - new Date(time).getTime();
  const secondDiff = Math.floor(diffMs / 1000);
  return {
    message: secondsToShortTimeString(secondDiff),
    shouldHightLight: secondDiff > 86_400,
  };
}

/** getLastActiveFormat port — 'Online' / '5 phút trước' / '3 giờ trước' / DD/MM/YYYY. */
export function getLastActiveFormat(date?: string | null): string {
  if (!date) {
    return '';
  }
  const diffInSeconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (diffInSeconds < 60) {
    return 'Online';
  }
  if (diffInSeconds < 60 * 60) {
    return `${Math.floor(diffInSeconds / 60)} phút trước`;
  }
  if (diffInSeconds < 60 * 60 * 24) {
    return `${Math.floor(diffInSeconds / 3600)} giờ trước`;
  }
  if (diffInSeconds < 60 * 60 * 24 * 30) {
    return `${Math.floor(diffInSeconds / (3600 * 24))} ngày trước`;
  }
  return formatDateTime2(date).split(', ')[1] ?? formatDateTime2(date);
}
