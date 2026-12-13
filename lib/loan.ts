import { addWeeks } from "date-fns";
import { z } from "zod";

export const LOAN_PERIOD_VALUES = [
  "WEEKLY",
  "BI_WEEKLY",
  "MONTHLY",
  "QUARTERLY",
] as const;

export type LoanPeriodValue = (typeof LOAN_PERIOD_VALUES)[number];

export const LOAN_TERM_UNIT_VALUES = ["MONTHS", "YEARS"] as const;

export type LoanTermUnitValue = (typeof LOAN_TERM_UNIT_VALUES)[number];

export const loanPeriodSchema = z.enum(LOAN_PERIOD_VALUES);
export const loanTermUnitSchema = z.enum(LOAN_TERM_UNIT_VALUES);

export const LOAN_PERIOD_LABEL: Record<LoanPeriodValue, string> = {
  WEEKLY: "Weekly",
  BI_WEEKLY: "Bi-weekly",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
};

export const LOAN_TERM_UNIT_LABEL: Record<LoanTermUnitValue, string> = {
  MONTHS: "Months",
  YEARS: "Years",
};

/** Amortization restated as a monthly amount so mixed periods can be totaled. */
export function monthlyEquivalent(
  amortization: number,
  period: LoanPeriodValue,
): number {
  switch (period) {
    case "WEEKLY":
      return (amortization * 52) / 12;
    case "BI_WEEKLY":
      return (amortization * 26) / 12;
    case "MONTHLY":
      return amortization;
    case "QUARTERLY":
      return amortization / 3;
  }
}

function calendarDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** A calendar day in `monthIndex` (0-based, may overflow), clamped to that month's length. */
function dateWithDay(year: number, monthIndex: number, day: number): Date {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastDay = new Date(
    firstOfMonth.getFullYear(),
    firstOfMonth.getMonth() + 1,
    0,
  ).getDate();
  return new Date(
    firstOfMonth.getFullYear(),
    firstOfMonth.getMonth(),
    Math.min(day, lastDay),
  );
}

/** Day the loan ends. That date is not itself a payment. */
export function loanEndDate(
  startDate: Date,
  termLength: number,
  termUnit: LoanTermUnitValue,
): Date {
  const start = calendarDay(startDate);
  if (termUnit === "YEARS") {
    return dateWithDay(
      start.getFullYear() + termLength,
      start.getMonth(),
      start.getDate(),
    );
  }
  return dateWithDay(start.getFullYear(), start.getMonth() + termLength, start.getDate());
}

/**
 * Payment `index` (0 = start date). Monthly and quarterly stay on the start
 * day's date, clamped only in shorter months.
 */
export function loanPaymentDate(
  startDate: Date,
  period: LoanPeriodValue,
  index: number,
): Date {
  const start = calendarDay(startDate);
  if (period === "WEEKLY") return addWeeks(start, index);
  if (period === "BI_WEEKLY") return addWeeks(start, index * 2);
  const months = period === "MONTHLY" ? index : index * 3;
  return dateWithDay(start.getFullYear(), start.getMonth() + months, start.getDate());
}

export type LoanSchedule = {
  /** Payments still due, including today. */
  paymentsLeft: number;
  /** Soonest payment that is today or later. */
  nextDue: Date | null;
  /** Last payment on the schedule. Null when the term has no payment dates. */
  payoffDate: Date | null;
  /** How many payments fall in the same calendar month as `asOf`, past or upcoming. */
  dueThisMonth: number;
};

/**
 * Walks the schedule once.
 * The first payment is the start date; the next follows `period` until the term ends.
 */
export function loanSchedule(
  startDate: Date,
  period: LoanPeriodValue,
  termLength: number,
  termUnit: LoanTermUnitValue,
  asOf: Date = new Date(),
): LoanSchedule {
  const today = calendarDay(asOf);
  const end = loanEndDate(startDate, termLength, termUnit);
  let paymentsLeftCount = 0;
  let nextDue: Date | null = null;
  let payoffDate: Date | null = null;
  let dueThisMonth = 0;
  for (let index = 0; index < 100_000; index++) {
    const due = loanPaymentDate(startDate, period, index);
    if (due.getTime() >= end.getTime()) break;
    payoffDate = due;
    if (
      due.getFullYear() === today.getFullYear() &&
      due.getMonth() === today.getMonth()
    ) {
      dueThisMonth += 1;
    }
    if (due.getTime() >= today.getTime()) {
      paymentsLeftCount += 1;
      if (!nextDue) nextDue = due;
    }
  }
  return {
    paymentsLeft: paymentsLeftCount,
    nextDue,
    payoffDate,
    dueThisMonth,
  };
}

/** Payments still due, including today. */
export function paymentsLeft(
  startDate: Date,
  period: LoanPeriodValue,
  termLength: number,
  termUnit: LoanTermUnitValue,
  asOf: Date = new Date(),
): number {
  return loanSchedule(startDate, period, termLength, termUnit, asOf).paymentsLeft;
}

export function formatLoanTerm(
  termLength: number,
  termUnit: LoanTermUnitValue,
): string {
  if (termUnit === "MONTHS") {
    return termLength === 1 ? "1 month" : `${termLength} months`;
  }
  return termLength === 1 ? "1 year" : `${termLength} years`;
}

export function formatPaymentsLeft(count: number): string {
  const n = Math.max(0, Math.trunc(count));
  return n === 1 ? "1 payment" : `${n} payments`;
}
