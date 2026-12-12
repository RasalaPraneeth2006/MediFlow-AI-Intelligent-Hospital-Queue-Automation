"use client";

import { ShieldAlert } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { LoadingBlock } from "@/components/ui/Spinner";
import type { Role } from "@/lib/api";
import { clearSession, homeFor, ROLE_LABEL, useSession, type Session } from "@/lib/session";

/**
 * Renders children only for a signed-in session of the right kind/role.
 * Signed-out (or expired / 401-cleared) users are redirected to the matching login.
 */
export function AuthGuard({
  kind,
  roles,
  children,
}: {
  kind: "staff" | "patient";
  roles?: readonly Role[];
  children: (session: Session) => ReactNode;
}) {
  const { ready, session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const loginPath = kind === "patient" ? "/patient/login" : "/staff/login";
  const wrongKind = ready && (!session || session.kind !== kind);

  useEffect(() => {
    if (wrongKind) {
      router.replace(`${loginPath}?next=${encodeURIComponent(pathname)}`);
    }
  }, [wrongKind, loginPath, pathname, router]);

  if (!ready || !session || wrongKind) {
    return <LoadingBlock label={ready ? "Redirecting to sign in…" : "Checking your session…"} className="min-h-[50vh]" />;
  }

  if (roles && !roles.includes(session.role)) {
    return <NoAccess session={session} roles={roles} />;
  }

  return <>{children(session)}</>;
}

function NoAccess({ session, roles }: { session: Session; roles: readonly Role[] }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-700">
        <ShieldAlert className="size-6" aria-hidden />
      </div>
      <h1 className="text-xl font-bold text-ink-900">This area isn&apos;t part of your role</h1>
      <p className="mt-2 text-sm text-ink-500">
        You are signed in as <strong>{ROLE_LABEL[session.role]}</strong>. This page is for{" "}
        {roles.map((r) => ROLE_LABEL[r]).join(" / ")}.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <ButtonLink href={homeFor(session.role)}>Go to my workspace</ButtonLink>
        <Button variant="secondary" onClick={() => clearSession()}>
          Sign in as someone else
        </Button>
      </div>
    </div>
  );
}

/** Narrower role check inside an already-guarded shell. */
export function RoleGate({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  return (
    <AuthGuard kind="staff" roles={roles}>
      {() => children}
    </AuthGuard>
  );
}
