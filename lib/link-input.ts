import { z } from "zod";
import { linkAppearanceSchema } from "./link-appearance";
import { imageLocationSchema } from "./tree-appearance";
import { serverLinkSchema } from "./validations";

// Validate the complete public input before building any Prisma write. Cross-field
// URL/product rules still run on the effective link in serverLinkSchema.
const fields = {
  ...serverLinkSchema.shape,
  ...linkAppearanceSchema.shape,
  thumbnail: z
    .union([z.literal(""), imageLocationSchema])
    .nullable()
    .optional(),
  scheduledStart: z
    .union([z.literal(""), z.iso.datetime({ offset: true })])
    .nullable()
    .optional(),
  scheduledEnd: z
    .union([z.literal(""), z.iso.datetime({ offset: true })])
    .nullable()
    .optional(),
};

export const createLinkInputSchema = z
  .object({
    ...fields,
    type: fields.type.default("LINK"),
  })
  .strict();

export const updateLinkInputSchema = z
  .object(fields)
  .partial()
  .extend({
    enabled: z.boolean().optional(),
  })
  .strict();

export const linkBooleanSchema = z.boolean();
