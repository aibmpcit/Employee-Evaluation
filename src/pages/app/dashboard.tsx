import { useMemo, useState } from "react";
import { BarChart3, Clock, Package, UsersRound, Wallet } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/state/auth";

export function DashboardPage() {
  const profile = useAuthStore((s) => s.profile);
  const [range, setRange] = useState("30d");

  const series = useMemo(
    () => [
      12, 18, 14, 22, 26, 19, 28, 31, 24, 29, 34, 30, 38, 41, 36, 44, 48, 45,
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Welcome{profile?.full_name ? `, ${profile.full_name}` : ""}.
          </p>
        </div>
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger className="w-[180px] bg-background">
            <SelectValue placeholder="Last 30 days" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="90d">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Employees"
          subtitle="Last 30 days"
          value="—"
          trend="+11%"
          icon={UsersRound}
        />
        <MetricCard
          title="Total Evaluations"
          subtitle="Last 30 days"
          value="—"
          trend="+11%"
          icon={Package}
        />
        <MetricCard
          title="Total Customers"
          subtitle="Last 30 days"
          value="—"
          trend="-17%"
          icon={Wallet}
          trendTone="down"
        />
        <MetricCard
          title="Pending Reviews"
          subtitle="Last 30 days"
          value="—"
          trend="+8%"
          icon={Clock}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>Sales Analytic</CardTitle>
              <CardDescription>Summary for the selected range.</CardDescription>
            </div>
            <Select value="jul" onValueChange={() => {}}>
              <SelectTrigger className="w-[160px] bg-background">
                <SelectValue placeholder="Jul 2023" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="jul">Jul 2023</SelectItem>
                <SelectItem value="jun">Jun 2023</SelectItem>
                <SelectItem value="may">May 2023</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Kpi label="Income" value="23,262.00" delta="+0.05%" tone="up" />
              <Kpi label="Expenses" value="11,135.00" delta="-0.05%" tone="down" />
              <Kpi label="Balance" value="48,135.00" delta="+0.05%" tone="up" />
            </div>
            <Separator />
            <MiniAreaChart series={series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales Target</CardTitle>
            <CardDescription>Daily and monthly goals.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                  Daily Target
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-lg font-semibold">650</div>
                  <div className="text-xs text-rose-600">↓</div>
                </div>

                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Monthly Target
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-lg font-semibold">145,00</div>
                  <div className="text-xs text-emerald-600">↑</div>
                </div>
              </div>
              <DonutChart value={0.62} />
            </div>

            <div className="rounded-xl border bg-muted/30 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <BarChart3 className="h-4 w-4 text-emerald-700" />
                Tip
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                This dashboard is an example layout; wire real metrics from Supabase next.
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  subtitle,
  value,
  trend,
  icon: Icon,
  trendTone = "up",
}: {
  title: string;
  subtitle: string;
  value: string;
  trend: string;
  icon: any;
  trendTone?: "up" | "down";
}) {
  return (
    <Card>
      <CardHeader className="space-y-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </div>
          <div className="rounded-full bg-emerald-50 p-2 text-emerald-700">
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex items-end justify-between">
        <div className="text-3xl font-semibold">{value}</div>
        <div
          className={cn(
            "text-xs font-medium",
            trendTone === "up" ? "text-emerald-600" : "text-rose-600",
          )}
        >
          {trend}
        </div>
      </CardContent>
    </Card>
  );
}

function Kpi({
  label,
  value,
  delta,
  tone,
}: {
  label: string;
  value: string;
  delta: string;
  tone: "up" | "down";
}) {
  return (
    <div className="rounded-xl border bg-muted/20 p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-semibold">{value}</div>
      <div
        className={cn(
          "mt-1 inline-flex items-center rounded-md px-2 py-1 text-[11px] font-medium",
          tone === "up" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700",
        )}
      >
        {delta}
      </div>
    </div>
  );
}

function MiniAreaChart({ series }: { series: number[] }) {
  const width = 720;
  const height = 220;
  const padding = 8;

  const max = Math.max(...series);
  const min = Math.min(...series);
  const range = Math.max(1, max - min);

  const points = series
    .map((v, i) => {
      const x = (i / (series.length - 1)) * (width - padding * 2) + padding;
      const y = height - padding - ((v - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const area = `${points} ${width - padding},${height - padding} ${padding},${height - padding}`;

  return (
    <div className="w-full overflow-hidden rounded-xl border bg-background">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[220px] w-full">
        <defs>
          <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="rgb(52 211 153)" stopOpacity="0.28" />
            <stop offset="1" stopColor="rgb(52 211 153)" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <polyline
          points={area}
          fill="url(#fill)"
          stroke="none"
        />
        <polyline
          points={points}
          fill="none"
          stroke="rgb(16 185 129)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function DonutChart({ value }: { value: number }) {
  const size = 140;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = c * value;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="transparent"
        stroke="rgb(229 231 235)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="transparent"
        stroke="rgb(52 211 153)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c - dash}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-foreground text-sm font-semibold"
      >
        {Math.round(value * 100)}%
      </text>
    </svg>
  );
}

