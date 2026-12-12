import { useCallback, useEffect, useRef, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  RecipeRunCardView,
  RecipeRunViewResult
} from '../../../../../shared/recipes/recipe-wire'

const ACTIVE_POLL_MS = 3_000

/** Card workflow đọc per-run (zero-leak): đọc 1 lần khi neo, poll chỉ khi run
 *  còn running/blocked; terminal thì dừng hẳn (dữ liệu không đổi nữa). */
export function useRecipeRunCardView(runId: string): {
  view: RecipeRunCardView | null
  unreadable: boolean
  reload: () => void
} {
  const [view, setView] = useState<RecipeRunCardView | null>(null)
  const [unreadable, setUnreadable] = useState(false)
  const reads = useRef(0)
  const [nonce, setNonce] = useState(0)

  const load = useCallback(async (): Promise<void> => {
    const read = ++reads.current
    try {
      const result = await callRuntimeRpc<RecipeRunViewResult>(
        { kind: 'local' },
        'recipes.runView',
        { runId },
        { timeoutMs: 10_000 }
      )
      if (read !== reads.current) {
        return
      }
      if (result?.ok && result.run) {
        setView(result.run)
        setUnreadable(false)
      } else {
        setUnreadable(true)
      }
    } catch {
      if (read === reads.current) {
        setUnreadable(true)
      }
    }
  }, [runId])

  useEffect(() => {
    void load()
    return () => {
      reads.current += 1
    }
  }, [load, nonce])

  const active = view?.status === 'running' || view?.status === 'blocked'
  useEffect(() => {
    if (!active) {
      return
    }
    const timer = setInterval(() => void load(), ACTIVE_POLL_MS)
    return () => clearInterval(timer)
  }, [active, load])

  return { view, unreadable, reload: () => setNonce((n) => n + 1) }
}
