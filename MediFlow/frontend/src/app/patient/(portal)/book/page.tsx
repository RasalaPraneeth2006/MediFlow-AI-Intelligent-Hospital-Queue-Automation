import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingForm } from "@/components/patient/BookingForm";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Book a visit" };

export default function BookPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <BookingForm />
    </Suspense>
  );
}
