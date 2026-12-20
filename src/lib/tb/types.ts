import { z } from "zod";

export const tbDeviceSchema = z.object({
  id: z.object({
    entityType: z.string(),
    id: z.string(),
  }),
  name: z.string(),
  label: z.string().nullable().optional(),
  type: z.string().optional(),
  customerId: z
    .object({
      entityType: z.string(),
      id: z.string(),
    })
    .nullable()
    .optional(),
  createdTime: z.number().optional(),
});

export type TbDevice = z.infer<typeof tbDeviceSchema>;

export const tbCustomerSchema = z.object({
  id: z.object({
    entityType: z.string(),
    id: z.string(),
  }),
  title: z.string(),
  email: z.string().nullable().optional(),
});

export type TbCustomer = z.infer<typeof tbCustomerSchema>;

export const tbPageSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    totalPages: z.number().optional(),
    totalElements: z.number().optional(),
    hasNext: z.boolean().optional(),
  });

export const tbAttributeSchema = z.object({
  key: z.string(),
  value: z.unknown(),
  lastUpdateTs: z.number().optional(),
});

export const tbTimeseriesPointSchema = z.object({
  ts: z.number(),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});

export const tbTimeseriesResponseSchema = z.record(
  z.string(),
  z.array(tbTimeseriesPointSchema)
);

export type TbTimeseriesResponse = z.infer<typeof tbTimeseriesResponseSchema>;
