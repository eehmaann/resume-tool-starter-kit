import { z } from "zod";

export const connectionProbeSchema = z.object({
  ready: z.literal(true),
});
