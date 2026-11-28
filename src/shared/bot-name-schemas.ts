import * as z from 'zod'

export const BOT_NAME_MAX_LENGTH = 64

const BotNameText = z
  .string()
  .trim()
  .max(BOT_NAME_MAX_LENGTH)
  // The name is written into the bot's files; a line break would forge their structure.
  .refine((name) => !/\p{Cc}/u.test(name), 'Bot names cannot contain control characters')

export const BotNameSchema = BotNameText.refine((name) => name.length > 0, 'Missing bot name')

/** A new bot's name; empty names it `UNNAMED_BOT_NAME`, numbered past the host's bots that hold it. */
export const NewBotNameSchema = BotNameText

export const UNNAMED_BOT_NAME = 'New bot'

/** `requested`, or with none "New bot", else the first free "New bot 2", "New bot 3"… among `bots`. */
export function newBotName(requested: string, bots: readonly { name: string }[]): string {
  if (requested.trim()) {
    return requested.trim()
  }
  const used = new Set(bots.map((bot) => bot.name.toLowerCase()))
  let name = UNNAMED_BOT_NAME
  for (let n = 2; used.has(name.toLowerCase()); n += 1) {
    name = `${UNNAMED_BOT_NAME} ${n}`
  }
  return name
}
