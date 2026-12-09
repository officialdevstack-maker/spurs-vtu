import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { after } from "next/server";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { Heartbeat } from "@/components/dashboard/heartbeat";
import { PinGate } from "@/components/dashboard/pin-gate";
import { DashboardSkeleton } from "@/components/ui/skeletons";
import { requireSpursUser } from "@/lib/spurs";
import { touchLastSeen } from "@/lib/db/customers";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await requireSpursUser();
  after(() => touchLastSeen(user.sub));

  return (
    <DashboardLayout>
      <Heartbeat />
      <Suspense fallback={<DashboardSkeleton />}>
        <PinGate>{children}</PinGate>
      </Suspense>
    </DashboardLayout>
  );
}