import { z } from 'zod'
import {
  BrowserTarget,
  OptionalBoolean,
  OptionalFiniteNumber,
  OptionalPlainString,
  requiredString
} from '../rpc-param-primitives'

export const CookieGet = BrowserTarget.extend({
  url: OptionalPlainString
})

export const CookieSet = BrowserTarget.extend({
  name: z.custom<string>((v) => typeof v === 'string' && v.length > 0, {
    message: 'Missing name or value'
  }),
  value: z.custom<string>((v) => typeof v === 'string', {
    message: 'Missing name or value'
  }),
  domain: OptionalPlainString,
  path: OptionalPlainString,
  secure: OptionalBoolean,
  httpOnly: OptionalBoolean,
  sameSite: OptionalPlainString,
  expires: OptionalFiniteNumber
})

export const CookieDelete = BrowserTarget.extend({
  name: requiredString('Missing cookie name'),
  domain: OptionalPlainString,
  url: OptionalPlainString
})

export const Viewport = BrowserTarget.extend({
  width: z.custom<number>((v) => typeof v === 'number' && v > 0, {
    message: 'Width and height must be positive numbers'
  }),
  height: z.custom<number>((v) => typeof v === 'number' && v > 0, {
    message: 'Width and height must be positive numbers'
  }),
  deviceScaleFactor: OptionalFiniteNumber,
  mobile: OptionalBoolean
})

export const Geolocation = BrowserTarget.extend({
  latitude: z.custom<number>((v) => typeof v === 'number', {
    message: 'Missing latitude or longitude'
  }),
  longitude: z.custom<number>((v) => typeof v === 'number', {
    message: 'Missing latitude or longitude'
  }),
  accuracy: OptionalFiniteNumber
})
