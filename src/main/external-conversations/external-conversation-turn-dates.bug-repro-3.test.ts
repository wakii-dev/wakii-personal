// BUG REPRO round 3 (bug-hunter, không commit): 3 bug cạnh TurnDates + ChatTurns.joined.
// Không fix — chỉ chứng minh.
import { describe, expect, it } from 'vitest'
import { TurnDates } from './external-conversation-turn-dates'
import { ChatTurns } from './external-conversation-chat-turns'

const P = 'pane-1'
const SESSION = 'session-1'

describe('bug repro round 3: TurnDates + ChatTurns.joined', () => {
  it('1. endedTurn nhánh replaced GHI ĐÈ sổ ended — mất date của turn đã end trước đó', () => {
    const d = new TurnDates()
    // Turn A mở rồi bị B replace; end của A được nghe → ended={1000}
    d.started(P, 1_000, 'X')
    expect(d.absorb(P, 2_000, 'Y')).toBe('next')
    expect(d.endedTurn(P)).toBe('replaced')
    expect(d.isEnded(P, 1_000)).toBe(true)
    // B (2000) bị C replace; end của B được nghe → nhánh 'replaced'
    d.absorb(P, 3_000, 'Z')
    d.endedTurn(P)
    // Hợp đồng (comment mergeEnded): "Ended turns keep their dates even as another chain ends" —
    // row còn kệ date 1_000 phải là turn A đọc lại. Thực tế nhánh 'replaced' dùng ended.set
    // thay vì mergeEnded → {1000} bị xoá.
    expect(d.isEnded(P, 1_000)).toBe(true) // ĐỎ: false → row A có thể mở turn ma
    expect(d.isEnded(P, 2_000)).toBe(true)
  })

  it('2a. absorb: re-date opener không đọc được (null) bị tính là turn MỚI — end thật bị nuốt', () => {
    const d = new TurnDates()
    d.started(P, 1_000, null) // opener không đọc được → openers=''
    // Row re-date cùng turn (send → handover), opener vẫn không đọc được
    d.absorb(P, 2_000, null)
    // End của turn (1000→2000 cùng một turn) được nghe
    const heard = d.endedTurn(P)
    // '' vs null không so khớp được → vào nhánh 'next', push replaced → end bị đọc là 'replaced'
    expect(heard).toBe('ended') // ĐỎ: 'replaced' — end thật bị nuốt, predecessorEnded arm sai
  })

  it('2b. started: cùng lỗi — opener null không bao giờ re-date, luôn push replaced', () => {
    const d = new TurnDates()
    d.started(P, 1_000, null)
    d.started(P, 2_000, null) // re-date cùng turn, opener vẫn null
    expect(d.endedTurn(P)).toBe('ended') // ĐỎ: 'replaced'
  })

  it('3. ChatTurns.joined thiếu guard isEnded — turn đã end đọc lại vẫn được told như turn mới', () => {
    const events: { kind: string; at?: number }[] = []
    const link = {
      source: 'slack' as const,
      externalId: 'T1:C1:1',
      sessionId: SESSION,
      agent: 'codex',
      paneKey: P,
      bot: { kind: 'bot' as const, botId: 'b1' },
      createdAt: 0
    }
    const row = {
      state: 'working',
      stateStartedAt: 1_000,
      structuredHost: { sessionId: SESSION }
    } as never
    const turns = new ChatTurns({
      promptsAudience: () => false,
      turnOpener: () => null,
      keepAdoptedTurn: () => {},
      readHookRow: () => row,
      pendingPrompt: () => null,
      chatTurnOrigin: () => 'delivery',
      chatTurnDelivered: () => true,
      chatTurnDelivery: () => undefined,
      chatTurnWaiting: () => false,
      runningTurnReported: () => false,
      workLinks: async () => [],
      workerActivities: async () => null,
      linkedFor: () => ({ link: link as never, workspace: { worktreeId: 'wt', sshHostId: null } }),
      emit: (event: { kind: string; at?: number }) => events.push(event),
      setTimer: () => ({ cancel: () => {} }),
      now: () => 0
    })
    // Turn 1 mở rồi end — ended={1000}
    turns.dates.started(P, 1_000, 'x-item')
    turns.dates.endedTurn(P)
    // Chat link vào giữa turn, nhưng row lead đang "working" đúng date của turn ĐÃ END
    // (đó là turn cũ đọc lại — observe() chặn, adopt() trả null; joined() không chặn)
    turns.joined(P, SESSION)
    // joined() kể lại turn đã end như turn mới, và dates.started() xoá sổ ended
    // ("the ended turn's dates no longer matter" chỉ đúng cho turn MỚI, không phải turn đọc lại)
    expect(events.filter((event) => event.kind === 'turn-started')).toEqual([]) // ĐỎ: 1 sự kiện
    expect(turns.dates.isEnded(P, 1_000)).toBe(true) // ĐỎ: joined xoá mất date đã end
    // Sau joined, ngay cả adopt() cũng mở lại turn ma cho cùng row
    expect(turns.adopt(P)).toBeNull() // ĐỎ: 1000
  })
})
