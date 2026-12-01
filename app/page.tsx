import Link from "next/link";
import { ArrowRight, ClipboardCheck, FileBarChart, GitBranch, GitPullRequestArrow, Network, Sparkles, UserCheck } from "lucide-react";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Headline } from "@/components/landing/headline";
import { HeroGraph } from "@/components/landing/hero-graph";
import { KanbanPreview } from "@/components/landing/kanban-preview";
import { ProcessFlow } from "@/components/landing/process-flow";
import { isDemoMode } from "@/lib/demo";
import { getCurrentUser } from "@/lib/session";
import { demoLoginAction } from "@/app/login/actions";

export const dynamic = "force-dynamic"; // reads DEMO_MODE and the session at request time

const FEATURES = [
  { icon: GitBranch, title: "Versioning", body: "Every edit is a new version — major.minor, variants, a visual version tree and side-by-side diffs. History is never rewritten." },
  { icon: GitPullRequestArrow, title: "Change control", body: "Change requests flow through evaluation, a CCA decision, an engineering change order, check-out/check-in locks and technical review." },
  { icon: Network, title: "Impact analysis", body: "Follow dependencies to see what a change ripples into, level by level — before anyone approves it." },
  { icon: ClipboardCheck, title: "Configuration audits", body: "Pressman's audit questions with automatic evidence: was the ECO done, reviewed, recorded, and was everything impacted updated?" },
  { icon: FileBarChart, title: "Status reporting", body: "Cycle time, approval rate, change volatility, a role-aware queue and a printable status report for any period." },
] as const;

export default async function LandingPage() {
  const demo = isDemoMode();
  const user = await getCurrentUser();
  const DemoButton = ({ label }: { label: string }) =>
    demo ? (
      <form action={demoLoginAction}>
        <Button type="submit" variant="outline" className="h-11 px-5 text-base">
          {label}
        </Button>
      </form>
    ) : null;

  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2" aria-label="Site">
          <a href="#process" className="hidden px-3 text-muted-foreground hover:text-foreground sm:inline">
            How it works
          </a>
          <a href="#features" className="hidden px-3 text-muted-foreground hover:text-foreground sm:inline">
            Features
          </a>
          <Button asChild variant="outline">
            <Link href={user ? "/projects" : "/login"}>{user ? "Open app" : "Sign in"}</Link>
          </Button>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="relative" aria-labelledby="hero-title">
          <div className="cf-dot-grid pointer-events-none absolute inset-0 -top-24 opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_75%)]" />
          {/* The graph sits to the right and fades out behind the headline so the text stays readable. */}
          <div className="pointer-events-none absolute inset-y-0 right-0 w-full max-w-4xl opacity-30 [mask-image:linear-gradient(to_right,transparent_0%,transparent_30%,black_75%)] lg:opacity-70">
            <HeroGraph />
          </div>
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-20 lg:grid-cols-[1.15fr_0.85fr] lg:pt-20">
            <div className="space-y-6" id="hero-title">
              <Headline />
              <p className="max-w-xl text-h3 font-normal text-muted-foreground">
                In student and small-company projects, requirements, designs and code change over chat — without approval, without knowing what else breaks, and without a record.
                ChangeFlow brings the formal software configuration management process into one tool.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild className="h-11 px-5 text-base">
                  <Link href={user ? "/projects" : "/login"}>
                    {user ? "Open app" : "Sign in"} <ArrowRight />
                  </Link>
                </Button>
                {!user && <DemoButton label="Try the demo" />}
              </div>
              <p className="text-small text-muted-foreground">What changed, why, who approved it, what did it affect — and was it done correctly?</p>
            </div>
            <div className="hidden pt-40 lg:block">
              <KanbanPreview />
            </div>
          </div>
        </section>

        {/* SCM process */}
        <section id="process" className="mx-auto max-w-6xl scroll-mt-8 space-y-6 px-6 py-16" aria-labelledby="process-title">
          <div className="max-w-2xl space-y-2">
            <p className="font-mono text-small text-primary-ink">The SCM process</p>
            <h2 id="process-title" className="text-[2rem] leading-tight font-bold">
              From a registered item to a released baseline
            </h2>
            <p className="text-muted-foreground">The configuration management process from Pressman &amp; Maxim — identification, version control, change control, impact management, configuration audit and status reporting — as one connected flow.</p>
          </div>
          <ProcessFlow />
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-8 space-y-6 px-6 py-16" aria-labelledby="features-title">
          <h2 id="features-title" className="text-[2rem] leading-tight font-bold">
            Everything a change touches, in one place
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="cf-card space-y-2 p-5">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary-ink">
                  <f.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="text-h3">{f.title}</h3>
                <p className="text-muted-foreground">{f.body}</p>
              </li>
            ))}
            <li className="cf-card space-y-2 p-5">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary-ink">
                <UserCheck className="size-5" aria-hidden="true" />
              </span>
              <h3 className="text-h3">Roles that mean something</h3>
              <p className="text-muted-foreground">Requester, developer, reviewer, CCA and auditor — enforced on the server, and nobody reviews or audits their own change.</p>
            </li>
          </ul>
        </section>

        {/* AI */}
        <section className="mx-auto max-w-6xl px-6 py-16" aria-labelledby="ai-title">
          <div className="relative overflow-hidden rounded-2xl border border-ai/40 bg-ai/5 p-8 sm:p-10">
            <div className="max-w-2xl space-y-3">
              <p className="inline-flex items-center gap-2 font-mono text-small text-ai-ink">
                <Sparkles className="size-4" aria-hidden="true" /> AI drafts, people decide
              </p>
              <h2 id="ai-title" className="text-[2rem] leading-tight font-bold">
                An assistant that writes the first draft — never the decision
              </h2>
              <p className="text-muted-foreground">
                It suggests affected items the dependency graph can&apos;t see, drafts the change report and release notes, explains diffs to reviewers and spots duplicate requests.
                Every suggestion carries a reason and an “AI-suggested” badge, and nothing changes until someone with the right role accepts it.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20 text-center">
          <h2 className="text-[2rem] font-bold">See it with real data</h2>
          <p className="mx-auto mt-2 max-w-xl text-muted-foreground">The demo project CampusConnect has ten configuration items, two baselines and fourteen change requests in every state.</p>
          <div className="mt-6 flex justify-center gap-3">
            {!user && <DemoButton label="Try the demo" />}
            <Button asChild className="h-11 px-5 text-base">
              <Link href={user ? "/projects" : "/login"}>{user ? "Open app" : "Sign in"}</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-small text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Logo withWordmark={false} />
            <span>Software Project Management (22CS710) — course project</span>
          </div>
          <div>Team: Member 1 · Member 2 · Member 3 · Member 4</div>
          <div>
            Process after Pressman &amp; Maxim, <em>Software Engineering: A Practitioner&apos;s Approach</em> (8th ed.)
          </div>
        </div>
      </footer>
    </div>
  );
}
