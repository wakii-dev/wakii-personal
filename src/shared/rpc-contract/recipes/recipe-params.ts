import * as z from 'zod'
import { requiredString } from '../rpc-param-primitives'

export const RecipeRunViewParams = z.strictObject({
  runId: requiredString('Run id must be text.')
})

export const RecipeGateApproveParams = z.strictObject({
  runId: requiredString('Run id must be text.')
})
