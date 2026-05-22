"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type RevenuePoint = {
  month: string;
  realised: number;
  pipeline: number;
};

export function RevenueChart({
  data,
  currency,
}: {
  data: RevenuePoint[];
  currency: string;
}): React.ReactElement {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="month" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
          <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
          <Tooltip
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--popover-foreground)",
              fontSize: 12,
            }}
            formatter={(value) => `${currency} ${Number(value).toFixed(2)}`}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="realised" name="Realised" fill="var(--chart-1)" radius={[4, 4, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill="var(--chart-1)" />
            ))}
          </Bar>
          <Bar dataKey="pipeline" name="Pipeline" fill="var(--chart-3)" radius={[4, 4, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill="var(--chart-3)" />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
