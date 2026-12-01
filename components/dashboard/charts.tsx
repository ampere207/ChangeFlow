"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Chart card with a "view as table" alternative (accessibility, spec §8). */
export function ChartCard({
  title,
  subtitle,
  table,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  table: { head: string[]; rows: (string | number)[][] };
  children: React.ReactNode;
  className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`cf-card flex flex-col p-4 ${className ?? ""}`} aria-label={title}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-h3">{title}</h2>
          {subtitle && <p className="text-small text-muted-foreground">{subtitle}</p>}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setAsTable((t) => !t)} aria-pressed={asTable} aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`} className="no-print">
          {asTable ? <BarChart3 /> : <Table2 />}
        </Button>
      </div>
      {asTable ? (
        <table className="w-full text-small">
          <thead>
            <tr className="text-left text-muted-foreground">
              {table.head.map((h, i) => (
                <th key={h} className={`pb-1 font-medium ${i > 0 ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                {r.map((c, j) => (
                  <td key={j} className={`py-1 ${j > 0 ? "text-right font-mono tabular" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        children
      )}
    </section>
  );
}

function TooltipBox({ title, rows }: { title?: string; rows: { label: string; value: string | number; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-small shadow-lg">
      {title && <p className="mb-1 font-medium">{title}</p>}
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} aria-hidden="true" />}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="ml-auto font-mono tabular">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

const axisTick = { fill: "var(--cf-muted)", fontSize: 11 };
const SERIES = ["var(--cf-series-1)", "var(--cf-series-2)", "var(--cf-series-3)", "var(--cf-series-4)", "var(--cf-series-5)"];

// ─── Donut: CRs by lifecycle stage ─────────────────────────────────────────

export function StageDonut({ stages, detail }: { stages: { id: string; label: string; count: number }[]; detail: { label: string; count: number }[] }) {
  const total = stages.reduce((s, x) => s + x.count, 0);
  const data = stages.map((s, i) => ({ ...s, color: SERIES[i]! }));
  return (
    <ChartCard title="Change requests by stage" subtitle={`${total} in total`} table={{ head: ["Status", "CRs"], rows: detail.map((d) => [d.label, d.count]) }}>
      <div className="flex flex-1 flex-col items-center gap-4 sm:flex-row">
        <div className="relative size-44 shrink-0">
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={data.filter((d) => d.count > 0)}
                dataKey="count"
                nameKey="label"
                innerRadius="62%"
                outerRadius="100%"
                stroke="var(--cf-surface)"
                strokeWidth={2}
                paddingAngle={1}
                animationDuration={600}
              >
                {data
                  .filter((d) => d.count > 0)
                  .map((d) => (
                    <Cell key={d.id} fill={d.color} />
                  ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <TooltipBox rows={[{ label: String(payload[0].name), value: `${payload[0].value} (${Math.round((Number(payload[0].value) / total) * 100)}%)`, color: (payload[0].payload as { color: string }).color }]} />
                  ) : null
                }
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-heading text-h1 font-bold tabular">{total}</span>
            <span className="text-[11px] text-muted-foreground">CRs</span>
          </div>
        </div>
        <ul className="w-full space-y-1.5 text-small" aria-label="Legend">
          {data.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.color }} aria-hidden="true" />
              <span>{d.label}</span>
              <span className="ml-auto font-mono tabular">{d.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}

// ─── Bars: one series, categories on x ─────────────────────────────────────

export function CategoryBars({ title, subtitle, data }: { title: string; subtitle?: string; data: { label: string; value: number }[] }) {
  return (
    <ChartCard title={title} subtitle={subtitle} table={{ head: [title.replace(/^CRs by /i, ""), "CRs"], rows: data.map((d) => [d.label, d.value]) }}>
      <div className="h-48">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 18, right: 4, bottom: 0, left: -24 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--cf-grid)" />
            <XAxis dataKey="label" tick={{ ...axisTick, fontSize: 10 }} interval={0} tickLine={false} axisLine={{ stroke: "var(--cf-border)" }} />
            <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "var(--cf-surface-2)" }}
              content={({ active, payload, label }) =>
                active && payload?.[0] ? <TooltipBox title={String(label)} rows={[{ label: "CRs", value: Number(payload[0].value), color: "var(--cf-bar)" }]} /> : null
              }
            />
            <Bar dataKey="value" fill="var(--cf-bar)" radius={[4, 4, 0, 0]} animationDuration={500}>
              <LabelList dataKey="value" position="top" fill="var(--cf-muted)" fontSize={11} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ─── Line: opened vs closed per week ───────────────────────────────────────

const fmtWeek = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function WeeklyLine({ weeks }: { weeks: { week: string; opened: number; closed: number }[] }) {
  const series = [
    { key: "opened", label: "Opened", color: "var(--cf-series-1)" },
    { key: "closed", label: "Closed", color: "var(--cf-series-2)" },
  ] as const;
  const last = weeks.length - 1;
  const endsTogether = weeks.length > 0 && Math.abs(weeks[last]!.opened - weeks[last]!.closed) < 1;
  return (
    <ChartCard
      title="Opened vs closed per week"
      subtitle="Last 8 weeks, weeks start Monday"
      table={{ head: ["Week of", "Opened", "Closed"], rows: weeks.map((w) => [fmtWeek(w.week), w.opened, w.closed]) }}
    >
      <ul className="mb-2 flex gap-4 text-small" aria-label="Legend">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: s.color }} aria-hidden="true" /> {s.label}
          </li>
        ))}
      </ul>
      <div className="h-56">
        <ResponsiveContainer>
          <LineChart data={weeks} margin={{ top: 8, right: 56, bottom: 0, left: -24 }}>
            <CartesianGrid vertical={false} stroke="var(--cf-grid)" />
            <XAxis dataKey="week" tickFormatter={fmtWeek} tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--cf-border)" }} />
            <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ stroke: "var(--cf-muted)", strokeDasharray: "3 3" }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={`Week of ${fmtWeek(String(label))}`}
                    rows={series.map((s) => ({ label: s.label, value: Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0), color: s.color }))}
                  />
                ) : null
              }
            />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--cf-surface)", strokeWidth: 2 }} animationDuration={600}>
                <LabelList
                  dataKey={s.key}
                  content={(props) => {
                    const { x, y, index } = props as { x: number; y: number; index: number };
                    if (index !== last) return null;
                    const dy = endsTogether ? (s.key === "opened" ? -5 : 11) : 4;
                    return (
                      <text x={x + 8} y={y + dy} fontSize={11} fill="var(--cf-muted)">
                        {s.label}
                      </text>
                    );
                  }}
                />
              </Line>
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
