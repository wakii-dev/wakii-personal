---
name: security-review
description: Checklist security phòng thủ cho code đang viết/merge — bật khi đụng authentication, user input, secrets, API endpoint, payment, sensitive data, third-party API. Cho @dev trước DONE, @reviewer khi review, @warden khi gate. Nguồn: WorldFlowAI/everything-claude-code (skills/security-review) — credit giữ nguyên.
agents:
  - "dev"
  - "mason"
  - "task-executor"
  - "reviewer"
  - "warden"
  - "forge"
---

# Security review (defensive — code của tổ chức)

> Khác `bug-hunter` (offensive, target external được ủy quyền): skill này soi
> **code mình đang viết** trước khi DONE/merge. Một vulnerability làm lộ cả
> nền tảng — khi nghi, thận trọng.

## Khi nào bật

- Implement authentication/authorization
- Xử lý user input / file upload
- Tạo API endpoint mới
- Đụng secrets/credentials
- Payment / sensitive data
- Tích hợp third-party API

## 1. Secrets management

**❌ Không bao giờ:**

```typescript
const apiKey = 'sk-proj-xxxxx' // secret hardcode
const dbPassword = 'password123' // trong source
```

**✅ Luôn:**

```typescript
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error('OPENAI_API_KEY not configured')
```

- [ ] Không key/token/password hardcode
- [ ] Secrets qua env; `.env.local` trong .gitignore
- [ ] Không secret trong git history
- [ ] Production secrets ở platform (Vercel/Railway), không trong repo

## 2. Input validation

```typescript
import { z } from 'zod'
const CreateUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  age: z.number().int().min(0).max(150)
})
export async function createUser(input: unknown) {
  const validated = CreateUserSchema.parse(input) // validate TRƯỚC khi xử lý
  return await db.users.create(validated)
}
```

File upload — đủ 3 lớp:

```typescript
function validateFileUpload(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error('File too large (max 5MB)')
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif']
  if (!allowedTypes.includes(file.type)) throw new Error('Invalid file type')
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif']
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0]
  if (!extension || !allowedExtensions.includes(extension))
    throw new Error('Invalid file extension')
  return true
}
```

- [ ] Mọi input validate bằng schema (whitelist, không blacklist)
- [ ] Upload giới hạn size + type + extension
- [ ] Không nhét user input thẳng query
- [ ] Error message không leak thông tin nhạy cảm

## 3. SQL injection

**❌ `SELECT * FROM users WHERE email = '${userEmail}'`** — concat chuỗi.

**✅ Parameterized:**

```typescript
await db.query('SELECT * FROM users WHERE email = $1', [userEmail])
```

- [ ] Mọi query parameterized / ORM đúng cách — không string concatenation

## 4. Authentication & authorization

```typescript
// ✅ token trong httpOnly cookie — KHÔNG localStorage (XSS)
res.setHeader('Set-Cookie', `token=${token}; HttpOnly; Secure; SameSite=Strict; Max-Age=3600`)

// ✅ authorization check TRƯỚC operation nhạy cảm
if (requester.role !== 'admin') {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
}
```

Row Level Security (Supabase):

```sql
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own data" ON users FOR SELECT
  USING (auth.uid() = id);
```

- [ ] Token httpOnly cookie, không localStorage
- [ ] Authorization check trước mọi operation nhạy cảm
- [ ] RLS bật (Supabase) / RBAC implement
- [ ] Session management secure

## 5. XSS

```typescript
import DOMPurify from 'isomorphic-dompurify'
const clean = DOMPurify.sanitize(html, {
  ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p'],
  ALLOWED_ATTR: []
})
```

- [ ] User HTML sanitize; CSP header cấu hình; không render dynamic content chưa validate

## 6. CSRF

- [ ] CSRF token trên state-changing operations; `SameSite=Strict` mọi cookie; double-submit cookie pattern

## 7. Rate limiting

```typescript
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 })
app.use('/api/', limiter)
// operation đắt (search...): stricter — 10 req/phút
```

- [ ] Rate limit mọi endpoint; stricter cho operation đắt; theo IP + theo user

## 8. Sensitive data exposure

```typescript
// ❌ console.log('User login:', { email, password })
// ✅ console.log('User login:', { email, userId })   // redact

// ❌ return { error: error.message, stack: error.stack }   // lộ nội bộ
// ✅ return { error: 'An error occurred. Please try again.' }
```

- [ ] Log redact (không password/token/secret); error user-facing chung chung; stack trace chỉ ở server log

## 9. Blockchain (khi có wallet)

- [ ] Wallet signature verified; transaction validate recipient + amount + balance; không blind signing

## 10. Dependency security

```bash
npm audit && npm audit fix && npm outdated
npm ci   # reproducible từ lock file — KHÔNG npm install trong CI
```

- [ ] `npm audit` sạch; lock file committed; Dependabot bật; update định kỳ

## Security tests (test bằng hành vi, không bằng implementation)

```typescript
test('requires authentication', async () => {
  const response = await fetch('/api/protected')
  expect(response.status).toBe(401)
})
test('requires admin role', async () => {
  const response = await fetch('/api/admin', { headers: { Authorization: `Bearer ${userToken}` } })
  expect(response.status).toBe(403)
})
test('rejects invalid input', async () => {
  const response = await fetch('/api/users', {
    method: 'POST',
    body: JSON.stringify({ email: 'not-an-email' })
  })
  expect(response.status).toBe(400)
})
```

## Pre-deployment checklist (trước MỌI production deploy)

- [ ] Secrets · Input validation · SQLi (parameterized) · XSS (sanitized) · CSRF
- [ ] Authn token handling · Authz role checks · Rate limiting
- [ ] HTTPS enforced · Security headers (CSP, X-Frame-Options)
- [ ] Error handling + Logging không lộ sensitive
- [ ] Dependencies sạch · RLS (Supabase) · CORS đúng · Upload validated
- [ ] Wallet signatures verified (nếu blockchain)

## Trong tổ chức

- @dev: chạy checklist này trước khi báo DONE khi slice đụng vùng kích hoạt
- @reviewer/@warden: finding security cite mục checklist này (file:line + mục số)
- OWASP-class finding (XSS/SQLi/auth-bypass/secret-leak) → **P0** + escalate
  captain — captain quyết định cho `@bug-hunter` phân tích sâu (defensive escalation)
- Resources: [OWASP Top 10](https://owasp.org/www-project-top-ten/) ·
  [Web Security Academy](https://portswigger.net/web-security)
