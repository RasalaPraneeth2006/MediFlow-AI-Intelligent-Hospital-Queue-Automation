import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { MobileActionBar } from "@/components/layout/MobileActionBar";
import { PublicHeader } from "@/components/layout/PublicHeader";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      {/* Bottom padding keeps the footer clear of the phone action bar. */}
      <div className="pb-16 md:pb-0">
        <Footer />
      </div>
      <MobileActionBar />
    </>
  );
}
