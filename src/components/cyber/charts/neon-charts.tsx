"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
} from "recharts";
import { motion } from "framer-motion";
import { Icon } from "@/components/cyber/icon";

/**
 * Neon chart components — recharts wrappers with cyberpunk neon styling.
 * Used to replace manual sparklines and add rich data visualization.
 */

// ===== Custom tooltip =====
function NeonTooltip({
  active,
  payload,
  label,
  color,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string | number;
  color?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border/60 bg-background/95 px-3 py-2 shadow-2xl backdrop-blur-md">
      {label !== undefined && (
        <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {String(label)}
        </div>
      )}
      {payload.map((p, i) => (
        <div
          key={i}
          className="flex items-center gap-2 text-xs"
          style={{ color: p.color ?? color }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              background: p.color ?? color,
              boxShadow: `0 0 6px ${p.color ?? color}`,
            }}
          />
          <span className="font-mono font-bold">{String(p.value ?? "")}</span>
          {p.name && (
            <span className="text-muted-foreground">{p.name}</span>
          )}
        </div>
      ))}
    </div>
  );
}

// ===== Activity Area Chart (per module, 7-day timeline) =====
export function NeonAreaChart({
  data,
  color,
  height = 80,
  showAxis = false,
}: {
  data: Array<{ label: string; value: number }>;
  color: string;
  height?: number;
  showAxis?: boolean;
}) {
  const gradientId = `neon-grad-${color.replace("#", "")}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.6} />
            <stop offset="100%" stopColor={color} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        {showAxis && (
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="rgba(255,255,255,0.06)"
            vertical={false}
          />
        )}
        {showAxis && (
          <XAxis
            dataKey="label"
            tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
            axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
            tickLine={false}
          />
        )}
        {showAxis && (
          <YAxis
            tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            width={20}
            allowDecimals={false}
          />
        )}
        <Tooltip
          cursor={{ stroke: color, strokeWidth: 1, strokeDasharray: "3 3" }}
          content={<NeonTooltip color={color} />}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={{ r: 2, fill: color, strokeWidth: 0 }}
          activeDot={{
            r: 4,
            fill: color,
            stroke: color,
            strokeWidth: 2,
            style: { filter: `drop-shadow(0 0 4px ${color})` },
          }}
          style={{ filter: `drop-shadow(0 0 4px ${color}88)` }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ===== Combined multi-line chart for module activity =====
export function NeonMultiLineChart({
  data,
  series,
  height = 220,
}: {
  data: Array<Record<string, unknown>>;
  series: Array<{ key: string; label: string; color: string }>;
  height?: number;
}) {
  const [visible, setVisible] = useState<Record<string, boolean>>(
    Object.fromEntries(series.map((s) => [s.key, true]))
  );
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {series.map((s) => (
          <button
            key={s.key}
            onClick={() => setVisible((v) => ({ ...v, [s.key]: !v[s.key] }))}
            className="flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider transition-all"
            style={{
              borderColor: visible[s.key] ? `${s.color}66` : "rgba(255,255,255,0.1)",
              color: visible[s.key] ? s.color : "var(--muted-foreground)",
              background: visible[s.key] ? `${s.color}12` : "transparent",
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background: visible[s.key] ? s.color : "var(--muted-foreground)",
                boxShadow: visible[s.key] ? `0 0 6px ${s.color}` : "none",
              }}
            />
            {s.label}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -16 }}>
          <CartesianGrid
            strokeDasharray="2 4"
            stroke="rgba(255,255,255,0.05)"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 9, fontFamily: "monospace" }}
            axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 9, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip content={<NeonTooltip />} />
          {series.map((s) =>
            visible[s.key] ? (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                dot={{ r: 2, fill: s.color, strokeWidth: 0 }}
                activeDot={{
                  r: 4,
                  fill: s.color,
                  style: { filter: `drop-shadow(0 0 4px ${s.color})` },
                }}
                style={{ filter: `drop-shadow(0 0 3px ${s.color}66)` }}
              />
            ) : null
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ===== Neon Pie Chart =====
export function NeonPieChart({
  data,
  height = 180,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  height?: number;
}) {
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <defs>
            {data.map((d, i) => (
              <linearGradient
                key={i}
                id={`pie-grad-${i}`}
                x1="0"
                y1="0"
                x2="1"
                y2="1"
              >
                <stop offset="0%" stopColor={d.color} stopOpacity={1} />
                <stop offset="100%" stopColor={d.color} stopOpacity={0.5} />
              </linearGradient>
            ))}
          </defs>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={45}
            outerRadius={75}
            paddingAngle={2}
            stroke="rgba(0,0,0,0.3)"
            strokeWidth={1}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={`url(#pie-grad-${i})`} />
            ))}
          </Pie>
          <Tooltip content={<NeonTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      {total > 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="font-mono text-2xl font-bold text-foreground">
            {total}
          </div>
          <div className="text-[8px] uppercase tracking-[0.25em] text-muted-foreground">
            total
          </div>
        </div>
      )}
    </div>
  );
}

// ===== Radial progress gauge =====
export function NeonRadialGauge({
  value,
  max = 100,
  color,
  label,
  size = 120,
}: {
  value: number;
  max?: number;
  color: string;
  label?: string;
  size?: number;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const data = [{ name: "progress", value: pct, fill: color }];
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          data={data}
          startAngle={90}
          endAngle={-270}
          innerRadius="68%"
          outerRadius="100%"
          barSize={8}
        >
          <PolarAngleAxis
            type="number"
            domain={[0, 100]}
            angleAxisId={0}
            tick={false}
          />
          <RadialBar
            background={{ fill: "rgba(255,255,255,0.05)" }}
            dataKey="value"
            cornerRadius={6}
            fill={color}
            style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="font-mono text-2xl font-bold"
          style={{ color, textShadow: `0 0 12px ${color}88` }}
        >
          {pct}%
        </motion.div>
        {label && (
          <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
            {label}
          </div>
        )}
      </div>
    </div>
  );
}

// ===== Sparkline (tiny inline chart) =====
export function NeonSparkline({
  data,
  color,
  height = 28,
  width = 80,
}: {
  data: number[];
  color: string;
  height?: number;
  width?: number;
}) {
  const chartData = data.map((v, i) => ({ i, v }));
  const gradId = `spark-${color.replace("#", "")}`;
  return (
    <ResponsiveContainer width={width} height={height}>
      <AreaChart data={chartData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.5} />
            <stop offset="100%" stopColor={color} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#${gradId})`}
          dot={false}
          style={{ filter: `drop-shadow(0 0 3px ${color}66)` }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
