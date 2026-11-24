// Company roster phase đầu (task_33da03e5dc3f) — danh mục nhân sự bot tập
// trung cấp công ty. Phòng ban KHÔNG tự khai bot: bot tuyển 1 lần ở công ty,
// assignment bot→group là dữ liệu riêng (groupId null = pool công ty).
// skillIds THAM CHIẾU skill catalog công ty (company.skills.catalog) — không
// khai trần nội dung skill.

/** Một nhân sự bot trong danh mục công ty. */
export type CompanyRosterMember = {
  /** Id danh mục (không phải botId Bots — bot được tạo/adopt ở slice 3). */
  id: string
  /** Tên nhân sự, duy nhất lower-case trong danh mục. */
  name: string
  /** Vai trò (vd 'worker', 'builder', 'qa'). */
  role: string
  /** Skill catalog công ty nhân sự này được cấp — tham chiếu tên skill. */
  skillIds: string[]
  /** Phòng ban nhận giao phó; null = đang ở pool công ty. */
  groupId: string | null
}
