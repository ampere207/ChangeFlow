import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/common/logo";
import { LoginForm } from "@/components/auth/login-form";
import { UserAvatar } from "@/components/common/user-avatar";
import { Button } from "@/components/ui/button";
import { DEMO_PASSWORD, DEMO_USERS, isDemoMode } from "@/lib/demo";
import { getCurrentUser } from "@/lib/session";
import { demoLoginAction } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  if (await getCurrentUser()) redirect("/projects");
  const { callbackUrl } = await searchParams;
  const demo = isDemoMode();

  return (
    <main className="cf-dot-grid flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-[400px] space-y-6">
        <Link href="/" className="mx-auto flex w-fit" aria-label="ChangeFlow home">
          <Logo />
        </Link>
        <div className="cf-card space-y-6 p-6">
          <div className="space-y-1">
            <h1 className="text-h2">Sign in</h1>
            <p className="text-muted-foreground">Every change, approved and accounted for.</p>
          </div>
          <LoginForm callbackUrl={callbackUrl} />
        </div>

        {demo && (
          <section aria-labelledby="demo-heading" className="cf-card space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="demo-heading" className="text-h3">
                Demo accounts
              </h2>
              <span className="text-small text-muted-foreground">
                password <code className="font-mono text-foreground">{DEMO_PASSWORD}</code>
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-1">
              {DEMO_USERS.map((u) => (
                <li key={u.key}>
                  <form action={demoLoginAction}>
                    <input type="hidden" name="user" value={u.key} />
                    <Button type="submit" variant="ghost" className="h-9 w-full justify-start gap-3 px-2">
                      <UserAvatar name={u.name} color={u.avatarColor} size={24} />
                      <span className="font-medium">{u.name}</span>
                      <span className="ml-auto font-mono text-small text-muted-foreground">{u.roles.join(", ").toLowerCase()}</span>
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
