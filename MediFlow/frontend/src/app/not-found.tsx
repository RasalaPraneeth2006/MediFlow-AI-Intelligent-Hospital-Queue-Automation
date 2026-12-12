import { Compass } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main id="main" className="hero-grid flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <Logo />
      <div className="mt-10 grid size-14 place-items-center rounded-2xl bg-white text-brand-700 shadow-sm">
        <Compass className="size-7" aria-hidden />
      </div>
      <h1 className="mt-4 font-display text-3xl font-bold text-ink-900">Page not found</h1>
      <p className="mt-2 max-w-md text-ink-500">This page doesn&apos;t exist or has moved.</p>
      <div className="mt-6 flex gap-2">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/hospitals" variant="secondary">
          Find a hospital
        </ButtonLink>
      </div>
    </main>
  );
}
