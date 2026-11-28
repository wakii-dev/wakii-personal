import { z } from 'zod'
import {
  MOBILE_PUSH_APNS_ENVIRONMENTS,
  MOBILE_PUSH_PLATFORMS
} from '../../notifications/mobile-push-contract'

export const NotificationUnsubscribeParams = z.object({
  subscriptionId: z
    .unknown()
    .transform((value) => (typeof value === 'string' && value.length > 0 ? value : ''))
    .pipe(z.string().min(1, 'Missing subscriptionId'))
})

/** Token digests past this cap are not asked about, so those phones keep the asking desktop's copy. */
export const NOTIFICATION_PUSH_COVERAGE_MAX_DIGESTS = 128

/** A mirroring desktop asks the session's execution host which of these phones it already pushed. */
export const NotificationPushCoverageParams = z.object({
  tokenDigests: z.array(z.string().min(1)).max(NOTIFICATION_PUSH_COVERAGE_MAX_DIGESTS),
  /** The notification subject the burst slot was taken for. */
  subject: z.string()
})

export type NotificationPushCoverageRequest = z.infer<typeof NotificationPushCoverageParams>

// Catch up after the delivered sequence (#8129); epoch identifies its counter lifetime across desktop restarts
// (#8591). Old clients retain seq-only cuts; replaying a watermark cannot duplicate already-delivered sequences.
export const NotificationGetMissedSinceParams = z.object({
  lastSeenSeq: z.number().int().min(0, 'lastSeenSeq must be a non-negative integer'),
  epoch: z.string().optional(),
  includeDesktopSuppressed: z.boolean().optional(),
  deliveredPushes: z
    .array(
      z.object({
        notificationId: z.string().min(1).max(2048),
        notificationEpoch: z.string().min(1).max(128),
        notificationSeq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
      })
    )
    .max(256)
    .optional()
})

export const NotificationPushFilterParams = z.object({
  onlyWhenDesktopAway: z.boolean().optional(),
  onlyWhenAgentNeedsInput: z.boolean().optional(),
  sound: z.boolean().optional()
})

export const NotificationRegisterPushParams = z
  .object({
    platform: z.enum(MOBILE_PUSH_PLATFORMS),
    token: z.string().min(1).max(4096),
    apnsEnvironment: z.enum(MOBILE_PUSH_APNS_ENVIRONMENTS).optional(),
    filter: NotificationPushFilterParams
  })
  // Device identity is handler-owned; reject caller-supplied deviceId instead of silently dropping it.
  .strict()
  // APNs tokens require their minting environment; never default a missing one to production.
  .refine((params) => params.platform !== 'ios' || params.apnsEnvironment !== undefined, {
    message: 'apnsEnvironment is required for ios'
  })

export const NotificationsSubscribeParams = z
  .object({ includeDesktopSuppressed: z.boolean().optional() })
  .optional()

// Why strict: the CLI author wrote every flag by hand, so a typo'd flag must
// error, not silently drop the field it was meant to carry.
export const NotificationsShowParams = z
  .object({
    title: z.string().min(1, 'Missing title').max(200),
    body: z.string().max(2000).optional()
  })
  .strict()

export const NotificationReportDesktopPresenceParams = z.object({ away: z.boolean() })
