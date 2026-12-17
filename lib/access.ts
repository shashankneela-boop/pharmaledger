import { z } from "zod";
import type { Ledger, Command } from "./ledger";
export const registration = z.object({
  ocp: z
    .string()
    .trim()
    .regex(/^\d{1,20}$/, "Enter the pharmacy accreditation number"),
  name: z.string().trim().min(2).max(140),
  applicant: z.string().trim().min(2).max(140),
  address: z.string().trim().min(6).max(250),
  approver: z.string().trim().min(2).max(140),
  position: z.enum(["Owner", "Designated manager"]),
  phone: z.string().trim().min(7).max(30),
});
export const decision = z
  .object({
    status: z.enum(["Entitled without conditions", "Entitled with conditions"]),
    number: z.string().min(7).max(40),
    checked: z.literal("on"),
    called: z.literal("on"),
    approval: z.literal("on"),
    conditions: z.string().max(500).optional(),
  })
  .refine(
    (x) =>
      x.status !== "Entitled with conditions" ||
      (x.conditions || "").trim().length >= 10,
    "Document review of operating conditions",
  );
export type RequestRecord = z.infer<typeof registration> & {
  id: string;
  status: string;
  email: string;
  url?: string;
};
export function authorized(role: string, c: Command) {
  if (role === "administrator") return true;
  if (role === "manager") return c.kind !== "settings";
  if (role === "accountant")
    return ["receipt", "invoice", "return", "dispute"].includes(c.kind);
  return false;
}
export function project(s: Ledger, role: string): Ledger {
  if (role === "staff")
    return {
      ...s,
      lines: s.lines.map((x) => ({
        ...x,
        rate: undefined,
        pa: null,
        verified: false,
      })),
      audit: [],
      disputes: [],
      rates: [],
      receipts: [],
      reps: [],
      notes: [],
    };
  if (role === "accountant") return { ...s, notes: [], reps: [], audit: [] };
  return s;
}
