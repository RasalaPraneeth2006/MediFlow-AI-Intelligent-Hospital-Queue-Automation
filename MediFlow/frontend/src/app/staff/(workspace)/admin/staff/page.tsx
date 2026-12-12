import type { Metadata } from "next";
import { StaffManagement } from "@/components/admin/StaffManagement";

export const metadata: Metadata = { title: "Staff" };

export default function Page() {
  return <StaffManagement />;
}
