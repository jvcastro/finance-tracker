import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { loanPeriodSchema, loanTermUnitSchema } from "@/lib/loan";
import { router, protectedProcedure } from "@/server/trpc";

const loanInput = z.object({
  name: z.string().min(1).max(120),
  bank: z.string().min(1).max(120),
  period: loanPeriodSchema,
  startDate: z.coerce.date(),
  termLength: z.number().int().positive().max(1200),
  termUnit: loanTermUnitSchema,
  amortization: z.number().positive(),
  remainingBalance: z.number().nonnegative(),
  notes: z.string().max(500).optional(),
});

function serializeLoan<T extends { amortization: unknown; remainingBalance: unknown }>(
  row: T,
) {
  return {
    ...row,
    amortization: Number(row.amortization),
    remainingBalance: Number(row.remainingBalance),
  };
}

export const loanRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session!.user!.id;
    const rows = await ctx.prisma.loan.findMany({
      where: { userId },
      orderBy: [{ bank: "asc" }, { name: "asc" }],
    });
    return rows.map(serializeLoan);
  }),
  create: protectedProcedure.input(loanInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session!.user!.id;
    const row = await ctx.prisma.loan.create({
      data: {
        userId,
        name: input.name.trim(),
        bank: input.bank.trim(),
        period: input.period,
        startDate: input.startDate,
        termLength: input.termLength,
        termUnit: input.termUnit,
        amortization: input.amortization,
        remainingBalance: input.remainingBalance,
        notes: input.notes?.trim() || null,
      },
    });
    return serializeLoan(row);
  }),
  update: protectedProcedure
    .input(loanInput.extend({ id: z.string(), notes: z.string().max(500).optional().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session!.user!.id;
      const existing = await ctx.prisma.loan.findFirst({
        where: { id: input.id, userId },
      });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      const row = await ctx.prisma.loan.update({
        where: { id: input.id },
        data: {
          name: input.name.trim(),
          bank: input.bank.trim(),
          period: input.period,
          startDate: input.startDate,
          termLength: input.termLength,
          termUnit: input.termUnit,
          amortization: input.amortization,
          remainingBalance: input.remainingBalance,
          notes: input.notes?.trim() || null,
        },
      });
      return serializeLoan(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session!.user!.id;
      const existing = await ctx.prisma.loan.findFirst({
        where: { id: input.id, userId },
      });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      await ctx.prisma.loan.delete({ where: { id: input.id } });
    }),
});
