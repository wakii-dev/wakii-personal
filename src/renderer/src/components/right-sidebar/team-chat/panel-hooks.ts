// HOI-59 SF-2b — panel hooks (move verbatim từ TeamChatPanel.tsx khi tách ≤300 dòng).
import { useCallback } from 'react'
import { channelOf, type TeamChatMessage } from './room-utils'

type SetStateList = (updater: (prev: TeamChatMessage[]) => TeamChatMessage[]) => void

/** Ask the worker for one older page; poll pageRes up to ~6 ticks (tick = 2s). */
export function useOlderPage(refs: {
  roomRef: React.RefObject<string>
  messagesRef: React.RefObject<TeamChatMessage[]>
  olderRef: React.RefObject<TeamChatMessage[]>
  pageSigRef: React.RefObject<string>
  setOlder: SetStateList
  setHasOlder: (value: boolean) => void
}): () => Promise<void> {
  const { roomRef, messagesRef, olderRef, pageSigRef, setOlder, setHasOlder } = refs
  return useCallback((): Promise<void> => {
    const roomNow = roomRef.current
    const landed = (messagesRef.current ?? []).filter((m) => channelOf(m) === roomNow)
    const all = [...(olderRef.current ?? []), ...landed]
    const oldest = all.length ? Math.min(...all.map((m) => m.at)) : Date.now()
    const sig = `p${Date.now()}`
    pageSigRef.current = sig
    return window.api.teamChat
      .pageReq({ sig, channel: roomNow, before: oldest })
      .then(async () => {
        for (let i = 0; i < 6; i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          const res = await window.api.teamChat.getPageRes({ sig }).catch((): null => null)
          if (!res || res.req !== sig || pageSigRef.current !== sig) {
            return
          }
          const parsed: TeamChatMessage[] = []
          for (const line of res.lines ?? []) {
            try {
              if (typeof line === 'string') {
                parsed.push(JSON.parse(line) as TeamChatMessage)
              }
            } catch {
              // skip broken line
            }
          }
          if (!parsed.length) {
            setHasOlder(false)
            return
          }
          setOlder((prev) => {
            const seen = new Set(prev.map((m) => m.at))
            const fresh: TeamChatMessage[] = []
            for (const m of parsed) {
              if (seen.has(m.at)) {
                continue
              }
              seen.add(m.at)
              fresh.push(m)
            }
            return [...fresh, ...prev].sort((a, b) => a.at - b.at)
          })
          return
        }
      })
      .catch(() => {})
  }, [roomRef, messagesRef, olderRef, pageSigRef, setOlder, setHasOlder])
}
