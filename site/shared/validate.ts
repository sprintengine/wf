/**
 * Validation for the `users` row, shared by the API (authoritative) and the
 * profile form (for immediate feedback), the same way the marketplace shares
 * its listing schema.
 */
import { z } from "zod";
import { COUNTIES, RESERVED_HANDLES, USER_LIMITS } from "./types.js";
import * as commonCopy from "../../copy/common.js";
import { say } from "../../copy/fill.js";

export const trimmed = (max: number) => z.string().trim().max(max);
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s.length ? s : null))
    .nullable()
    .optional();

export const county = z.enum(COUNTIES);

export const HANDLE_PATTERN = /^[a-z0-9-]+$/;

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(
    USER_LIMITS.handleMin,
    say(commonCopy.useAHandleOfAtLeast, { handleMin: USER_LIMITS.handleMin }),
  )
  .max(
    USER_LIMITS.handleMax,
    say(commonCopy.keepYourHandleToHandleMaxCharacters, {
      handleMax: USER_LIMITS.handleMax,
    }),
  )
  .regex(HANDLE_PATTERN, commonCopy.useOnlyLowercaseLettersNumbersAnd)
  .refine((h) => !isReservedHandle(h), commonCopy.thatHandleIsReserved);

export function isReservedHandle(handle: string): boolean {
  return (RESERVED_HANDLES as readonly string[]).includes(handle);
}

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, commonCopy.enterAPhoneNumberWithDigits)
  .transform((s) => s.replace(/[^0-9+]/g, ""));

/** PUT /api/me. Contact is optional here; only publishing a listing asks for it. */
export const userInputSchema = z.object({
  displayName: trimmed(USER_LIMITS.displayNameMax).min(
    2,
    commonCopy.useANameOfAtLeast,
  ),
  handle: handleSchema.optional(),
  county: county.nullable().optional(),
  contactEmail: z
    .string()
    .trim()
    .email(commonCopy.enterAValidEmailAddress)
    .max(120)
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  contactPhone: phone
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  contactWhatsapp: z.boolean().optional().default(false),
  bio: optionalText(USER_LIMITS.bioMax),
  // No default: the marketplace's profile form never sends it, and must not reset it.
  autoFollow: z.boolean().optional(),
});

export type UserInputParsed = z.infer<typeof userInputSchema>;
