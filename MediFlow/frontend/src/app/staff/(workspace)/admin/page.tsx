import type { Metadata } from "next";
import { AdminOverview } from "@/components/admin/AdminOverview";

export const metadata: Metadata = { title: "Hospital overview" };

export default function Page() {
  return <AdminOverview />;
}
