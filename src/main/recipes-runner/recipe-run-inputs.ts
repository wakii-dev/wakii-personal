import type { RecipeDefinition } from '../recipes'
import { valueTypeMismatch } from './recipe-run-value-resolution'

export type RecipeRunInputIssue = { field: string; message: string }

/** Hàng rào cuối trước run (design §8): đối chiếu inputs caller truyền vào với port
 *  đã khai báo. Static validator đã chốt cấu trúc recipe; thiếu/sai/lạ đều liệt kê
 *  hết một lượt để CLI báo một lần. */
export function validateRunInputs(
  recipe: RecipeDefinition,
  inputs: Record<string, unknown>
): RecipeRunInputIssue[] {
  const issues: RecipeRunInputIssue[] = []
  const ports = recipe.inputs ?? {}
  for (const [field, value] of Object.entries(inputs)) {
    const port = ports[field]
    if (port === undefined) {
      issues.push({ field, message: `không phải input đã khai báo của recipe "${recipe.id}"` })
      continue
    }
    const mismatch = valueTypeMismatch(port.type, value)
    if (mismatch !== null) {
      issues.push({ field, message: mismatch })
    }
  }
  for (const [field, port] of Object.entries(ports)) {
    if (port.required === true && !(field in inputs)) {
      issues.push({ field, message: 'required nhưng thiếu' })
    }
  }
  return issues
}
