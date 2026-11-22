import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { z } from 'zod';
import { Alert, Button, Field, Icon, Input, Spinner, useForm } from '@wakii/ui-kit';
import { useAppDispatch, useAppSelector } from './store';
import { loginSession } from './session-slice';

/**
 * Login surface S2 (S2-T4 — master plan §15 Slice 2 Task 4): POST /api/auth/v1/login
 * qua auth-client — access token vào MEMORY (redux session slice), refresh token về
 * httpOnly cookie `wakii_rt` do auth-svc set. Không localStorage (§14.1-3).
 *
 * UI/UX theo doltech LmsStudentLogin (user directive 2026-10-31 — "UI/UX giống
 * doltech"): 2 cột từ ≥1120px (info trái + banner auto-slider phải, dots bên dưới),
 * 1 cột stack info→banner ở dưới. Banner crossfade framer-motion 3.25s/slide như
 * AUTO_SLIDE_TIME_IN_SECONDS của doltech; dots hiển thị slide hiện tại. Form
 * email/password thay Google-SSO button (auth-svc v1 là email/password; SSO Google
 * sẽ đi qua auth-bridge exchange ở SF sau). Register không có trên surface v1
 * (S2 = migration login-only) — user mới tạo qua API v2 legacy trong demo.
 */

const AUTO_SLIDE_MS = 3250; // doltech AUTO_SLIDE_TIME_IN_SECONDS = 3.25

// Banner assets doltech (CDN công khai của sản phẩm legacy — parity UI theo directive)
const IMG_SLIDES = [
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/3842e061-79b5-4f70-9b48-b6219f75883d.png',
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/a9164fdd-da6c-45f3-9412-b8409cc7241c.png',
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1ab85428-c6b7-47fd-a8ba-9fa33b8d5d4c.png',
] as const;

const loginSchema = z.object({
  email: z.string().min(1, 'Email bắt buộc').email('Email không hợp lệ'),
  password: z.string().min(1, 'Mật khẩu bắt buộc'),
});

type LoginFormValues = { email: string; password: string };

/** Banner auto-slider — crossfade + dots (doltech DolSimpleSlider + ItemDotSlider).
 * img onError → gradient panel cùng slide (CDN chết không vỡ layout). */
function BannerSlider() {
  const [current, setCurrent] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrent((c) => (c + 1) % IMG_SLIDES.length);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section aria-label="Giới thiệu" className="w-full">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-line bg-s2">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={current}
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-accent/15 via-s2 to-s3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            // motion token — 150-200ms là chuẩn enter; crossfade banner dài hơn một chút
            // cho mượt (doltech slider fade), vẫn ease token.
            transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
          >
            {!failed.has(current) && (
              <img
                alt=""
                src={IMG_SLIDES[current]}
                className="size-full object-cover"
                onError={() => setFailed((prev) => new Set(prev).add(current))}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {/* DotSlider doltech — flex gap-8px, dot active màu accent (aria-hidden: slider
       * tự chạy, không phải control; nội dung mô tả ở aria-label section) */}
      <div aria-hidden="true" className="mt-3 flex justify-center gap-2">
        {IMG_SLIDES.map((_, index) => (
          <span
            key={index}
            className={`size-2 rounded-pill transition-colors duration-200 ${
              index === current ? 'bg-accent' : 'bg-line'
            }`}
          />
        ))}
      </div>
    </section>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const sessionStatus = useAppSelector((s) => s.session.status);
  const loginError = useAppSelector((s) => s.session.loginError);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginFormValues>({
    schema: loginSchema,
    initialValues: { email: '', password: '' },
    mode: 'onSubmit',
  });

  const from = useMemo(
    () => (location.state as { from?: string } | null)?.from ?? '/',
    [location.state],
  );

  // Đang boot (re-hydrate từ cookie) → spinner — không flash form, không redirect sớm.
  if (sessionStatus === 'booting') {
    return (
      <section className="flex min-h-[calc(100vh-100px)] items-center justify-center">
        <Spinner label="Đang kiểm tra phiên đăng nhập" size="large" />
      </section>
    );
  }

  // Session sống (cookie re-hydrate hoặc vừa login) → về đích deep-link.
  if (sessionStatus === 'authenticated') {
    return <Navigate to={from} replace />;
  }

  async function submit(data: LoginFormValues) {
    setSubmitting(true);
    try {
      const result = await dispatch(loginSession({ email: data.email, password: data.password }));
      if (loginSession.fulfilled.match(result)) {
        navigate(from, { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="flex min-h-[calc(100vh-100px)] items-start justify-center px-5 pb-10 pt-8 max-lg:items-center md:items-center md:px-6">
      {/* Layout doltech: 1 cột → 2 cột 460px từ 1120px */}
      <div className="grid w-full max-w-[460px] grid-cols-1 gap-10 lg:max-w-none lg:grid-cols-[repeat(2,minmax(0,460px))] lg:items-center lg:justify-center">
        {/* SectionMainInfo — logo + heading + helper + form (doltech LoginInfo) */}
        <div className="flex flex-col gap-6 lg:pr-12">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-2 bg-accent text-white"
            >
              <Icon name="menu-bars" size={12} />
            </span>
            <span className="text-h1 font-semibold tracking-tight text-ink">Boilerplate</span>
          </div>

          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-2">
              <h1 className="text-h3 font-semibold text-ink">Đăng nhập vào Boilerplate</h1>
              <p className="text-body text-ink3">
                Đăng nhập bằng tài khoản của bạn để vào không gian làm việc — phiên được giữ
                bằng cookie bảo mật, không lưu token trong trình duyệt.
              </p>
            </div>

            <form
              aria-label="Form đăng nhập"
              className="flex flex-col gap-3"
              onSubmit={form.handleSubmit(submit)}
            >
              <Field label="Email" htmlFor="auth-email" error={form.errors.email}>
                <Input
                  id="auth-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  value={form.values.email}
                  invalid={!!form.errors.email}
                  onChange={form.handleChange('email')}
                />
              </Field>
              <Field label="Mật khẩu" htmlFor="auth-password" error={form.errors.password}>
                <Input
                  id="auth-password"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  value={form.values.password}
                  invalid={!!form.errors.password}
                  onChange={form.handleChange('password')}
                />
              </Field>
              {loginError && <Alert type="error" variant="outlined" message={loginError} />}
              <Button className="mt-1 w-full" htmlType="submit" loading={submitting} disabled={submitting} block>
                Đăng nhập
              </Button>
            </form>

            <p className="text-center text-meta text-ink3">
              Demo: <code>alice@demo.local</code> / <code>demo-password</code>
            </p>
          </div>
        </div>

        {/* SectionBanner — auto-slider + dots (doltech SectionBanner) */}
        <BannerSlider />
      </div>
    </section>
  );
}
