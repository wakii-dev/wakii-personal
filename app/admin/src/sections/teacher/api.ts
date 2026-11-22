// API layer teacher home — live-first hook theo pattern app/shell/src/api/lms.ts
// (useLmsDashboard): GỌI endpoint thật trước, lỗi bất kỳ → FIXTURE_TEACHER_HOME.
// UI render GIỐNG HỆT từ 2 nguồn (một shape TeacherHomeData + cờ `source`).
//
// ⚠️ CONTRACT CHỜ: GET /api/lms/v1/teacher/home là hợp đồng tương lai — aggregate
// mà doltech ghép từ nhiều API (schedules-within-7-days + assignment tracking +
// attendance tracking + teacher ticket + final-test statistic). Khi LMS service
// land: giữ shape TeacherHomeData (fixture.ts), UI không đổi.
//
// Khác shell: admin chưa có @tanstack/react-query + QueryClientProvider nên hook
// dùng useEffect + AbortController timeout (10s — same LMS_TIMEOUT_MS shell);
// public contract { data, source, isPending } giữ nguyên shape lms.ts.
import { useEffect, useState } from 'react';
import { FIXTURE_TEACHER_HOME, type TeacherHomeData } from './fixture.js';

const TEACHER_HOME_TIMEOUT_MS = 10_000;

export const TEACHER_HOME_ENDPOINT = '/api/lms/v1/teacher/home';

/** Nguồn dữ liệu — 'live' khi LMS service trả OK, 'fixture' khi fetch fail. */
export type TeacherHomeSource = 'live' | 'fixture';

export interface TeacherHomeResult {
  data: TeacherHomeData;
  source: TeacherHomeSource;
  isPending: boolean;
}

/** Fetcher thường — test/unit import trực tiếp khi cần. */
export async function fetchTeacherHome(
  fetchImpl: typeof fetch = fetch.bind(globalThis),
): Promise<TeacherHomeData> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error(`timeout ${TEACHER_HOME_TIMEOUT_MS}ms`)),
    TEACHER_HOME_TIMEOUT_MS,
  );
  try {
    const res = await fetchImpl(TEACHER_HOME_ENDPOINT, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as TeacherHomeData;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * useTeacherHome — live-first, fixture fallback (mirror useLmsDashboard):
 * lỗi bất kỳ (LMS chưa có = 404/501, gateway chết, mạng) → FIXTURE_TEACHER_HOME.
 * isPending vẫn trả fixture để UI demo đầy đủ ngay (same lms.ts).
 */
export function useTeacherHome(): TeacherHomeResult {
  const [result, setResult] = useState<TeacherHomeResult>({
    data: FIXTURE_TEACHER_HOME,
    source: 'fixture',
    isPending: true,
  });

  useEffect(() => {
    let cancelled = false;
    fetchTeacherHome()
      .then((data) => {
        if (!cancelled) {
          setResult({ data, source: 'live', isPending: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResult({ data: FIXTURE_TEACHER_HOME, source: 'fixture', isPending: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return result;
}
