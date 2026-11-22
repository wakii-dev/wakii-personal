// Fixture user dùng chung nhiều suite (mirror UserRef auth.yaml — TEST-ONLY).
export const TEST_USER = {
  id: 'u1',
  email: 'alice@demo.local',
  displayName: 'Alice',
  roles: ['admin'],
} as const;
