import type { Metadata } from "next";
import { DepartmentsManager } from "@/components/admin/DepartmentsManager";

export const metadata: Metadata = { title: "Departments" };

export default function Page() {
  return <DepartmentsManager />;
}
