// Provider detection dùng chung (tách từ skill-create-home.ts để status module
// không vòng phụ thuộc). Detection fail không chặn thao tác skill.
import { detectInstalledAgentsWithShellPathHydration } from '../../preflight/agent-detection'

export async function detectedProviders(): Promise<readonly string[]> {
  try {
    return await detectInstalledAgentsWithShellPathHydration()
  } catch {
    return []
  }
}
