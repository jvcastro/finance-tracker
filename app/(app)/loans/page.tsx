import { Suspense } from "react"

import { LoansPage } from "@/components/loans/loans-page"
import { Skeleton } from "@/components/ui/skeleton"

function LoansPageFallback() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Skeleton className="h-6 w-36" />
        <Skeleton className="mt-2 h-4 w-full max-w-md" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<LoansPageFallback />}>
      <LoansPage />
    </Suspense>
  )
}
