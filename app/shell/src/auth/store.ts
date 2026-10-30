// store.ts — ONE Redux store owned by the shell (§14.2: "remotes register slices"
// — remote slice vào đây qua registerRemoteSlices khi S3+ đổ về, KHÔNG tạo store
// riêng trong remote). Chưa cài redux-persist: whitelist (§14.1-3) chỉ gồm
// prefs/drafts khi những slice đó xuất hiện — session-slice CỐ TÌNH không persist
// (re-hydrate từ refresh cookie, xem session-slice.ts header).
import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import sessionReducer from './session-slice';

/** Factory — unit test tạo store MỚI mỗi case (session là state có trạng thái:
 * booting→authenticated/anonymous; dùng chung singleton sẽ leak giữa các test). */
export function makeStore() {
  return configureStore({
    reducer: {
      session: sessionReducer,
    },
  });
}

/** Store của host (App dùng) — MỘT store cho cả app theo §14.2. */
export const store = makeStore();

export type AppState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

/** Typed hooks — consumer dùng 2 hook này (không dùng useSelector thô để khỏi cast). */
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<AppState>();
