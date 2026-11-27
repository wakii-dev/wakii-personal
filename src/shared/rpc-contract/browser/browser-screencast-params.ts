import { z } from 'zod'
import { BrowserTarget, OptionalBoolean, OptionalFiniteNumber } from '../rpc-param-primitives'

export const Screencast = BrowserTarget.extend({
  format: z
    .unknown()
    .optional()
    .transform((v) => (v === 'png' ? 'png' : 'jpeg'))
    .pipe(z.enum(['png', 'jpeg'])),
  quality: OptionalFiniteNumber,
  maxWidth: OptionalFiniteNumber,
  maxHeight: OptionalFiniteNumber,
  viewportWidth: OptionalFiniteNumber,
  viewportHeight: OptionalFiniteNumber,
  deviceScaleFactor: OptionalFiniteNumber,
  mobile: OptionalBoolean,
  everyNthFrame: OptionalFiniteNumber,
  minFrameIntervalMs: OptionalFiniteNumber,
  // Ask for frame credit; the host echoes `frameAck: true` in `ready`. Old hosts strip it.
  frameAck: z.literal(1).optional()
})
