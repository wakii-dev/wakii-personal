// session-slice.ts — S2-T4 (master plan §15 Slice 2 Task 4, Step 2): redux session
// slice CHỨA user profile + roles — server-of-truth là auth-svc, slice chỉ là bản
// chiếu trong RAM của shell.
//
// KHÔNG whitelist vào redux-persist (§14.1-3: "Never tokens or PII"): session
// re-hydrate từ httpOnly cookie `wakii_rt` qua auth.refresh() khi app load
// (bootstrapSession) — F5/closed-tab vẫn còn phiên nhờ cookie, không cần persist.
// Persist whitelist (khi S3 thêm prefs/drafts slices) phải GIỮ nguyên không có
// 'session' — slice này cố tình không đăng ký với persistReducer nào.
//
// Trạng thái khởi đầu là 'booting' (KHÔNG phải 'anonymous'): RequireAuth chờ
// refresh cookie xong mới quyết redirect — tránh flash trang login khi F5 ở
// trang sâu (deep-link redirect loop của bản tokenStorage cũ).
import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { ApiError } from '@wakii/fe-shared';
import { auth } from '../api';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export type SessionStatus = 'booting' | 'authenticated' | 'anonymous';

export interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  /** Lỗi nghiệp vụ hiện tại của form login (401/500/mạng) — Alert trên form đọc. */
  loginError: string | null;
}

const initialState: SessionState = { status: 'booting', user: null, loginError: null };

/** Re-hydrate session từ refresh cookie khi app load (S2-T4 Step 2). 401/không
 * cookie = chưa login — anonymous là TRẠNG THÁI THƯỜNG, không phải lỗi. */
export const bootstrapSession = createAsyncThunk('session/bootstrap', async () => {
  return auth.refresh();
});

export const loginSession = createAsyncThunk(
  'session/login',
  async ({ email, password }: { email: string; password: string }, { rejectWithValue }) => {
    try {
      return await auth.login(email, password);
    } catch (err) {
      // message người-dùng theo error envelope (mirror LoginPage cũ) — reject giữ
      // string để extraReducer đơn giản; lỗi mạng rơi về thông báo chung.
      if (err instanceof ApiError) {
        if (err.status === 401) {
          return rejectWithValue('Email hoặc mật khẩu không đúng.');
        }
        return rejectWithValue(err.message);
      }
      return rejectWithValue('Không kết nối được máy chủ đăng nhập.');
    }
  },
);

/** Logout qua cookie (auth.logout — revoke + server xoá wakii_rt) — không ném khi
 * mạng chết (intent đăng xuất thắng); navigate về /login do caller (NavBar). */
export const logoutSession = createAsyncThunk('session/logout', async () => {
  await auth.logout();
});

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    /** Form blur/unmount xoá lỗi cũ — tránh Alert treo qua lần mở trang kế. */
    sessionErrorCleared(state) {
      state.loginError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapSession.fulfilled, (state, action: PayloadAction<SessionUser>) => {
        state.status = 'authenticated';
        state.user = action.payload;
      })
      .addCase(bootstrapSession.rejected, (state) => {
        state.status = 'anonymous';
        state.user = null;
      })
      .addCase(loginSession.fulfilled, (state, action: PayloadAction<SessionUser>) => {
        state.status = 'authenticated';
        state.user = action.payload;
        state.loginError = null;
      })
      .addCase(loginSession.rejected, (state, action) => {
        state.loginError = (action.payload as string | undefined) ?? 'Đăng nhập thất bại.';
      })
      .addCase(logoutSession.fulfilled, (state) => {
        state.status = 'anonymous';
        state.user = null;
      })
      // defensive: logout chết-mạng cũng phải rời trạng thái authenticated (memory đã clear)
      .addCase(logoutSession.rejected, (state) => {
        state.status = 'anonymous';
        state.user = null;
      });
  },
});

export const { sessionErrorCleared } = sessionSlice.actions;
export default sessionSlice.reducer;
