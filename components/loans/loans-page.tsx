"use client"

import * as React from "react"
import { zodResolver } from "@/lib/zod-resolver"
import {
  IconBuildingBank,
  IconCalendarDue,
  IconCalendarMonth,
  IconCalendarRepeat,
  IconCash,
  IconFlag,
  IconDotsVertical,
  IconPencil,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react"
import { type ColumnDef } from "@tanstack/react-table"
import { differenceInCalendarDays } from "date-fns"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { DataTable } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter"
import { formatDate } from "@/lib/format"
import {
  formatLoanTerm,
  formatPaymentsLeft,
  loanSchedule,
  LOAN_PERIOD_LABEL,
  LOAN_PERIOD_VALUES,
  LOAN_TERM_UNIT_LABEL,
  LOAN_TERM_UNIT_VALUES,
  monthlyEquivalent,
  paymentsLeft,
  type LoanPeriodValue,
  type LoanSchedule,
  type LoanTermUnitValue,
} from "@/lib/loan"
import { trpc } from "@/lib/trpc/react"

const loanFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  bank: z.string().trim().min(1, "Bank is required").max(120),
  period: z.enum(LOAN_PERIOD_VALUES),
  startDate: z.string().min(1, "Start date is required"),
  termLength: z.coerce
    .number()
    .int("Use a whole number")
    .positive("How long must be at least 1")
    .max(1200),
  termUnit: z.enum(LOAN_TERM_UNIT_VALUES),
  amortization: z.coerce.number().positive("Amortization must be greater than 0"),
  remainingBalance: z.coerce
    .number()
    .nonnegative("Remaining balance cannot be negative"),
  notes: z.string().max(500).optional(),
})

type LoanForm = z.infer<typeof loanFormSchema>

type LoanRow = {
  id: string
  name: string
  bank: string
  period: LoanPeriodValue
  startDate: Date
  termLength: number
  termUnit: LoanTermUnitValue
  amortization: number
  remainingBalance: number
  notes: string | null
}

const emptyForm: LoanForm = {
  name: "",
  bank: "",
  period: "MONTHLY",
  startDate: todayInputValue(),
  termLength: 12,
  termUnit: "MONTHS",
  amortization: undefined as unknown as number,
  remainingBalance: undefined as unknown as number,
  notes: "",
}

function todayInputValue() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

function toDateInput(date: Date | string) {
  const value = typeof date === "string" ? new Date(date) : date
  const month = String(value.getMonth() + 1).padStart(2, "0")
  const day = String(value.getDate()).padStart(2, "0")
  return `${value.getFullYear()}-${month}-${day}`
}

function parseDateInput(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, month - 1, day)
}

function sameCalendarDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function duePhrase(date: Date) {
  const days = differenceInCalendarDays(date, new Date())
  if (days === 0) return "Due today"
  if (days === 1) return "Due tomorrow"
  return `Due in ${days} days`
}

function scheduleFor(loan: LoanRow) {
  return loanSchedule(
    loan.startDate,
    loan.period,
    loan.termLength,
    loan.termUnit
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-destructive text-xs">{message}</p>
}

export function LoansPage() {
  const fmt = useCurrencyFormatter()
  const utils = trpc.useUtils()
  const loansQuery = trpc.loan.list.useQuery()
  const loans = loansQuery.data ?? []

  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<LoanRow | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<LoanRow | null>(null)
  const [filter, setFilter] = React.useState("")

  const form = useForm<LoanForm>({
    resolver: zodResolver(loanFormSchema),
    defaultValues: emptyForm,
  })

  React.useEffect(() => {
    if (!open) return
    if (editing) {
      form.reset({
        name: editing.name,
        bank: editing.bank,
        period: editing.period,
        startDate: toDateInput(editing.startDate),
        termLength: editing.termLength,
        termUnit: editing.termUnit,
        amortization: editing.amortization,
        remainingBalance: editing.remainingBalance,
        notes: editing.notes ?? "",
      })
      return
    }
    form.reset(emptyForm)
  }, [open, editing, form])

  const createLoan = trpc.loan.create.useMutation({
    onSuccess: async () => {
      await utils.loan.list.invalidate()
      toast.success("Loan added")
      setOpen(false)
    },
    onError: (err) => toast.error(err.message),
  })

  const updateLoan = trpc.loan.update.useMutation({
    onSuccess: async () => {
      await utils.loan.list.invalidate()
      toast.success("Loan updated")
      setOpen(false)
    },
    onError: (err) => toast.error(err.message),
  })

  const deleteLoan = trpc.loan.delete.useMutation({
    onSuccess: async () => {
      await utils.loan.list.invalidate()
      toast.success("Loan deleted")
      setPendingDelete(null)
    },
    onError: (err) => toast.error(err.message),
  })

  const saving = createLoan.isPending || updateLoan.isPending

  function openCreate() {
    setEditing(null)
    setOpen(true)
  }

  function onSubmit(values: LoanForm) {
    const payload = {
      name: values.name,
      bank: values.bank,
      period: values.period,
      startDate: parseDateInput(values.startDate),
      termLength: values.termLength,
      termUnit: values.termUnit,
      amortization: values.amortization,
      remainingBalance: values.remainingBalance,
      notes: values.notes?.trim() ? values.notes.trim() : undefined,
    }
    if (editing) {
      updateLoan.mutate({
        id: editing.id,
        ...payload,
        notes: payload.notes ?? null,
      })
      return
    }
    createLoan.mutate(payload)
  }

  const totals = React.useMemo(() => {
    let remaining = 0
    let monthly = 0
    let dueThisMonthCount = 0
    let dueThisMonthAmount = 0
    const byBank = new Map<
      string,
      { label: string; remaining: number; count: number }
    >()
    const insights: { loan: LoanRow; schedule: LoanSchedule }[] = []
    for (const loan of loans) {
      const schedule = scheduleFor(loan)
      insights.push({ loan, schedule })
      remaining += loan.remainingBalance
      monthly += monthlyEquivalent(loan.amortization, loan.period)
      dueThisMonthCount += schedule.dueThisMonth
      dueThisMonthAmount += schedule.dueThisMonth * loan.amortization
      const key = loan.bank.trim().toLowerCase()
      const existing = byBank.get(key)
      if (existing) {
        existing.remaining += loan.remainingBalance
        existing.count += 1
      } else {
        byBank.set(key, {
          label: loan.bank.trim(),
          remaining: loan.remainingBalance,
          count: 1,
        })
      }
    }
    const open = insights.filter((item) => item.schedule.paymentsLeft > 0)
    const debtFree = open.reduce<(typeof open)[number] | null>((latest, item) => {
      if (!item.schedule.payoffDate) return latest
      if (
        !latest?.schedule.payoffDate ||
        item.schedule.payoffDate.getTime() > latest.schedule.payoffDate.getTime()
      ) {
        return item
      }
      return latest
    }, null)
    const withNext = open.filter((item) => item.schedule.nextDue)
    const nextDue = withNext.reduce<(typeof withNext)[number] | null>(
      (soonest, item) => {
        if (!item.schedule.nextDue) return soonest
        if (
          !soonest?.schedule.nextDue ||
          item.schedule.nextDue.getTime() < soonest.schedule.nextDue.getTime()
        ) {
          return item
        }
        return soonest
      },
      null
    )
    const nextBatch = nextDue?.schedule.nextDue
      ? withNext.filter(
          (item) =>
            item.schedule.nextDue &&
            sameCalendarDay(item.schedule.nextDue, nextDue.schedule.nextDue!)
        )
      : []
    const payoffOrder = [...insights].sort((a, b) => {
      const aOpen = a.schedule.paymentsLeft > 0
      const bOpen = b.schedule.paymentsLeft > 0
      if (aOpen !== bOpen) return aOpen ? -1 : 1
      const aTime = a.schedule.payoffDate?.getTime() ?? 0
      const bTime = b.schedule.payoffDate?.getTime() ?? 0
      return aTime - bTime
    })
    return {
      count: loans.length,
      remaining,
      monthly,
      dueThisMonthCount,
      dueThisMonthAmount,
      debtFree,
      nextDue,
      nextAmount: nextBatch.reduce((sum, item) => sum + item.loan.amortization, 0),
      nextNames: nextBatch.map((item) => item.loan.name),
      payoffOrder,
      byBank: [...byBank.values()].sort((a, b) => b.remaining - a.remaining),
    }
  }, [loans])

  const columns = React.useMemo<ColumnDef<LoanRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Loan",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium">{row.original.name}</p>
            {row.original.notes ? (
              <p className="text-muted-foreground max-w-56 truncate">
                {row.original.notes}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: "bank",
        header: "Bank",
      },
      {
        accessorKey: "period",
        header: "Period",
        cell: ({ row }) => LOAN_PERIOD_LABEL[row.original.period],
      },
      {
        id: "term",
        header: "How long",
        cell: ({ row }) =>
          formatLoanTerm(row.original.termLength, row.original.termUnit),
      },
      {
        accessorKey: "startDate",
        header: "Started",
        cell: ({ row }) => formatDate(row.original.startDate),
      },
      {
        accessorKey: "amortization",
        header: () => <div className="text-right">Amortization</div>,
        meta: { className: "text-right" },
        cell: ({ row }) => (
          <div className="text-right tabular-nums">
            {fmt(row.original.amortization)}
            <p className="text-muted-foreground text-[0.625rem]">
              {LOAN_PERIOD_LABEL[row.original.period].toLowerCase()}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "remainingBalance",
        header: () => <div className="text-right">Still to pay</div>,
        meta: { className: "text-right" },
        cell: ({ row }) => (
          <div className="text-right font-medium tabular-nums">
            {fmt(row.original.remainingBalance)}
          </div>
        ),
      },
      {
        id: "paymentsLeft",
        header: () => <div className="text-right">Payments left</div>,
        meta: { className: "text-right" },
        cell: ({ row }) => (
          <div className="text-muted-foreground text-right tabular-nums">
            {formatPaymentsLeft(
              paymentsLeft(
                row.original.startDate,
                row.original.period,
                row.original.termLength,
                row.original.termUnit
              )
            )}
          </div>
        ),
      },
      {
        id: "payoff",
        header: "Paid off",
        cell: ({ row }) => {
          const payoff = scheduleFor(row.original).payoffDate
          return payoff ? formatDate(payoff) : "—"
        },
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="px-2"
                aria-label={`Actions for ${row.original.name}`}
              >
                <IconDotsVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => {
                  setEditing(row.original)
                  setOpen(true)
                }}
              >
                <IconPencil className="size-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setPendingDelete(row.original)}
              >
                <IconTrash className="size-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [fmt]
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Loan Tracker</h1>
          <p className="text-muted-foreground text-sm">
            Record each loan, what you pay each period, and how much is left.
            Totals use the amounts you enter.
          </p>
        </div>
        <Button onClick={openCreate}>
          <IconPlus className="size-4" />
          Add loan
        </Button>
      </div>

      {loansQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Loans</CardDescription>
              <IconBuildingBank
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">{totals.count}</p>
              <p className="text-muted-foreground mt-2 text-xs">
                Active loans on this list.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Still to pay</CardDescription>
              <IconCash
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">
                {fmt(totals.remaining)}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                Sum of remaining balances.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Monthly amortization</CardDescription>
              <IconCalendarRepeat
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">
                {fmt(totals.monthly)}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                Weekly, bi-weekly, and quarterly payments converted to a month.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Debt-free</CardDescription>
              <IconFlag
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {totals.debtFree?.schedule.payoffDate
                  ? formatDate(totals.debtFree.schedule.payoffDate)
                  : totals.count === 0
                    ? "—"
                    : "Paid off"}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                {totals.debtFree
                  ? `Last payment is ${totals.debtFree.loan.name}.`
                  : totals.count === 0
                    ? "Add a loan to see when the debt ends."
                    : "All loan schedules have ended."}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Next payment</CardDescription>
              <IconCalendarDue
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {totals.nextDue?.schedule.nextDue
                  ? formatDate(totals.nextDue.schedule.nextDue)
                  : "—"}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                {totals.nextDue?.schedule.nextDue
                  ? `${duePhrase(totals.nextDue.schedule.nextDue)} · ${fmt(totals.nextAmount)} · ${totals.nextNames.join(", ")}`
                  : "No upcoming payments."}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80 shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardDescription>Due this month</CardDescription>
              <IconCalendarMonth
                className="text-muted-foreground size-5 shrink-0"
                aria-hidden
              />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">
                {fmt(totals.dueThisMonthAmount)}
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                {totals.dueThisMonthCount === 1
                  ? "1 payment scheduled this month."
                  : `${totals.dueThisMonthCount} payments scheduled this month.`}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {totals.payoffOrder.length > 0 ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">When the debt ends</CardTitle>
            <CardDescription>
              Payoff is the last scheduled payment. Next due includes today.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-border/60 divide-y">
              {totals.payoffOrder.map(({ loan, schedule }) => (
                <li
                  key={loan.id}
                  className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{loan.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {loan.bank}
                      {schedule.paymentsLeft > 0 && schedule.nextDue
                        ? ` · Next ${formatDate(schedule.nextDue)} (${duePhrase(schedule.nextDue).toLowerCase()})`
                        : " · Schedule finished"}
                    </p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p className="font-medium">
                      {schedule.payoffDate
                        ? formatDate(schedule.payoffDate)
                        : "—"}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatPaymentsLeft(schedule.paymentsLeft)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {totals.byBank.length > 0 ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Still to pay by bank</CardTitle>
            <CardDescription>
              Remaining balance grouped by the bank name you entered.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-border/60 divide-y">
              {totals.byBank.map((bank) => (
                <li
                  key={bank.label.toLowerCase()}
                  className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{bank.label}</p>
                    <p className="text-muted-foreground text-xs">
                      {bank.count === 1 ? "1 loan" : `${bank.count} loans`}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium tabular-nums">
                    {fmt(bank.remaining)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {loansQuery.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <DataTable
          columns={columns}
          data={loans}
          globalFilter={filter}
          onGlobalFilterChange={setFilter}
          filterPlaceholder="Search loans…"
          emptyMessage="No loans yet. Add one to start tracking what you still owe."
          mobileScrollHint="Swipe sideways to see amortization and remaining balance."
          tableClassName="min-w-[980px]"
        />
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setEditing(null)
        }}
      >
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit loan" : "Add loan"}</DialogTitle>
            <DialogDescription>
              Update how much more to pay when you make a payment. That amount
              stays as you entered it until you change it.
            </DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="grid gap-2">
              <Label htmlFor="loan-name">Name</Label>
              <Input
                id="loan-name"
                placeholder="Car loan, housing…"
                {...form.register("name")}
              />
              <FieldError message={form.formState.errors.name?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="loan-bank">Bank</Label>
              <Input
                id="loan-bank"
                placeholder="BDO, BPI…"
                {...form.register("bank")}
              />
              <FieldError message={form.formState.errors.bank?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="loan-start">Start date</Label>
              <Input id="loan-start" type="date" {...form.register("startDate")} />
              <p className="text-muted-foreground text-xs">
                First payment. Payments left counts each due date from this day
                through the end of the term, including today.
              </p>
              <FieldError message={form.formState.errors.startDate?.message} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Period</Label>
                <Select
                  value={form.watch("period")}
                  onValueChange={(v) =>
                    form.setValue("period", v as LoanPeriodValue, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOAN_PERIOD_VALUES.map((period) => (
                      <SelectItem key={period} value={period}>
                        {LOAN_PERIOD_LABEL[period]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="loan-term">How long</Label>
                <div className="flex gap-2">
                  <Input
                    id="loan-term"
                    type="number"
                    min={1}
                    step={1}
                    className="w-20"
                    {...form.register("termLength")}
                  />
                  <Select
                    value={form.watch("termUnit")}
                    onValueChange={(v) =>
                      form.setValue("termUnit", v as LoanTermUnitValue, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger className="min-w-0 flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LOAN_TERM_UNIT_VALUES.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {LOAN_TERM_UNIT_LABEL[unit]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <FieldError message={form.formState.errors.termLength?.message} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="loan-amortization">Amortization</Label>
                <Input
                  id="loan-amortization"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Payment each period"
                  {...form.register("amortization")}
                />
                <FieldError
                  message={form.formState.errors.amortization?.message}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="loan-remaining">How much more to pay</Label>
                <Input
                  id="loan-remaining"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Remaining balance"
                  {...form.register("remainingBalance")}
                />
                <FieldError
                  message={form.formState.errors.remainingBalance?.message}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="loan-notes">Notes (optional)</Label>
              <Textarea
                id="loan-notes"
                placeholder="Account number, payoff target…"
                {...form.register("notes")}
              />
              <FieldError message={form.formState.errors.notes?.message} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {editing ? "Save changes" : "Add loan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingDelete != null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
      >
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Delete loan</DialogTitle>
            <DialogDescription>
              Delete {pendingDelete?.name ?? "this loan"}? This only removes it
              from the loan tracker.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteLoan.isPending}
              onClick={() => {
                if (pendingDelete) deleteLoan.mutate({ id: pendingDelete.id })
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
