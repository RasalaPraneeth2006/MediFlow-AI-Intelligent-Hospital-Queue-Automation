import type { Metadata } from "next";
import { ProfileForm } from "@/components/patient/ProfileForm";

export const metadata: Metadata = { title: "My profile" };

export default function ProfilePage() {
  return <ProfileForm />;
}
