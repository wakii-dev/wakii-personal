import type { z } from 'zod'
import type { SendParams } from './send-params'

export type SendParamsInput = Pick<
  z.infer<typeof SendParams>,
  'subject' | 'body' | 'type' | 'priority' | 'threadId'
>
