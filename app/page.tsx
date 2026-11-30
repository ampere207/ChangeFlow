import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/lib/demo";
import { demoLoginAction } from "@/app/login/actions";

export const dynamic = "force-dynamic"; // reads DEMO_MODE at request time

/** Minimal landing page; the full animated version is built in Phase 6. */
export default function LandingPage() {
  return (
    <main className="cf-dot-grid flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <Button asChild variant="outline">
          <Link href="/login">Sign in</Link>
        </Button>
      </header>
      <section className="mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <h1 className="text-display font-bold">
          Every change, approved and{" "}
          <span className="bg-gradient-to-r from-primary to-info bg-clip-text text-transparent">accounted for.</span>
        </h1>
        <p className="max-w-xl text-h3 font-normal text-muted-foreground">
          Requirements, designs and code change informally — over chat, without approval or a record. ChangeFlow brings the formal SCM process into one
          easy tool.
        </p>
        <div className="flex gap-3">
          <Button asChild className="h-10 px-4">
            <Link href="/login">Sign in</Link>
          </Button>
          {isDemoMode() && (
            <form action={demoLoginAction}>
              <Button type="submit" variant="outline" className="h-10 px-4">
                Try the demo
              </Button>
            </form>
          )}
        </div>
      </section>
      <footer className="py-6 text-center text-small text-muted-foreground">
        Software Project Management (22CS710) · after Pressman &amp; Maxim, <em>Software Engineering: A Practitioner&apos;s Approach</em>
      </footer>
    </main>
  );
}
