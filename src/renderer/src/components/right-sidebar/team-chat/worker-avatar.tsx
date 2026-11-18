// Avatar worker dạng SVG inline (CEO 18/11, nâng chuẩn icon cùng ngày): ngôn ngữ nét
// Lucide/Feather — grid 24×24, stroke 1.75, linecap/linejoin round, mỗi icon 2-4 nét
// đặc trưng nhận diện được ở 16px. Monochrome stroke currentColor — caller style
// màu/tint theo palette role. Tự viết path, không dependency icon library.
const ROLE_ICONS: Record<string, React.JSX.Element> = {
  // captain — mỏ neo (Lucide anchor)
  captain: (
    <>
      <circle cx="12" cy="5" r="3" />
      <path d="M12 8v13" />
      <path d="M5 12H2a10 10 0 0 0 20 0h-3" />
    </>
  ),
  // weaver — thoi dệt (khối dệt mượt + chỉ ngang giữa)
  weaver: (
    <>
      <path d="M12 4c4 3 6 5 6 8s-2 5-6 8c-4-3-6-5-6-8s2-5 6-8z" />
      <path d="M6.5 12h11" />
    </>
  ),
  // smith — búa (đầu búa vuông nghiêng + cán chéo)
  smith: (
    <>
      <path d="M3 21l8.5-8.5" />
      <path d="M12.5 5.5l6 6L15 15l-6-6z" />
    </>
  ),
  // forge — lửa trên đe (ngọn lửa cong + thân đe 2 nét ngang)
  forge: (
    <>
      <path d="M12 3c3 3.5 5 5.5 5 9a5 5 0 0 1-10 0c0-1.5.5-3 1.6-4.7.4 1.4 1.1 2.3 2.1 2.9-1-2.6-.2-5 1.3-7.2z" />
      <path d="M6 21h12M9 18h6" />
    </>
  ),
  // mason — tường gạch (viền bo + mạch ngang dọc)
  mason: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M4 12h16M12 5v7M8 12v7M16 12v7" />
    </>
  ),
  // scout — kính ngắm (vòng + vạch 4 hướng + tâm)
  scout: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  // warden — khiên
  warden: (
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
  ),
  // designer — cọ vẽ (thân nghiêng + đầu lông cong)
  designer: (
    <>
      <path d="M18 3l3 3-9.5 9.5-4 1 1-4z" />
      <path d="M8 14c-2 0-4 1.5-4 5 4 0 5-2 5-4" />
    </>
  )
}

/** Role nhận diện SVG theo tên worker (captain/weaver/…); worker lạ + captain role = person. */
export function avatarRoleOf(name: string, role?: string): string {
  const known = String(name || '').toLowerCase()
  if (ROLE_ICONS[known]) {
    return known
  }
  return role === 'worker' || role === 'captain' ? 'person' : ''
}

/** Node SVG theo role; role lạ → person mặc định. */
export function WorkerAvatar({
  role,
  size = 14
}: {
  role: string
  size?: number
}): React.JSX.Element {
  const icon = ROLE_ICONS[role] ?? (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 21a7 7 0 0 1 14 0" />
    </>
  )
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      data-testid="worker-avatar"
    >
      {icon}
    </svg>
  )
}
