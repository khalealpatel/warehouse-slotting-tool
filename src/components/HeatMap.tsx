"use client";

import { AISLES, BAYS, BULK_AISLES } from "@/lib/grid";

/* Sequential single-hue ramp (blue, light to dark). Square-root scale so a few
   very fast bays do not wash out the rest. Empty bays are neutral gray. */
const RAMP = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
const EMPTY = "#eeede9";

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function heatColor(picks: number, max: number): string {
  if (picks <= 0 || max <= 0) return EMPTY;
  const t = Math.min(1, Math.sqrt(picks / max)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(t));
  const f = t - i;
  const a = hexToRgb(RAMP[i]);
  const b = hexToRgb(RAMP[i + 1]);
  const mix = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${mix.join(",")})`;
}

const CELL = 20;
const GAP = 2;
const PAD_LEFT = 26;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
export const MAP_WIDTH = PAD_LEFT + AISLES * (CELL + GAP) + 4;
export const MAP_HEIGHT = PAD_TOP + BAYS * (CELL + GAP) + PAD_BOTTOM;

type Props = {
  title: string;
  heat: number[];
  max: number;
  hovered: number | null;
  onHover: (cell: number | null) => void;
};

export function HeatMap({ title, heat, max, hovered, onHover }: Props) {
  // Bay 0 sits at the bottom next to the pack station, so rows run bottom to top.
  const x = (aisle: number) => PAD_LEFT + aisle * (CELL + GAP);
  const y = (bay: number) => PAD_TOP + (BAYS - 1 - bay) * (CELL + GAP);
  const bulkX = x(BULK_AISLES[0]) - 2;
  const bulkW = (BULK_AISLES[1] - BULK_AISLES[0] + 1) * (CELL + GAP) + 2;

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      className="mx-auto h-auto w-full max-w-[300px]"
      role="img"
      aria-label={`${title}. Floor heat map: each cell is one bay, colored by picks per week across its 3 levels. Pack station at aisle 0, bay 0. Bulk zone in aisles 8 and 9.`}
      onMouseLeave={() => onHover(null)}
    >
      {Array.from({ length: AISLES }, (_, a) => (
        <text key={`a${a}`} x={x(a) + CELL / 2} y={PAD_TOP - 5} textAnchor="middle" fontSize="8" fill="#6b6862">
          {a}
        </text>
      ))}
      {[0, 5, 10, 15, 19].map((b) => (
        <text key={`b${b}`} x={PAD_LEFT - 5} y={y(b) + CELL / 2 + 3} textAnchor="end" fontSize="8" fill="#6b6862">
          {b}
        </text>
      ))}
      {heat.map((picks, i) => {
        const aisle = Math.floor(i / BAYS);
        const bay = i % BAYS;
        const active = hovered === i;
        return (
          <rect
            key={i}
            x={x(aisle)}
            y={y(bay)}
            width={CELL}
            height={CELL}
            rx={3}
            fill={heatColor(picks, max)}
            stroke={active ? "#1c1b19" : "none"}
            strokeWidth={active ? 1.5 : 0}
            onMouseEnter={() => onHover(i)}
          >
            <title>{`Aisle ${aisle}, bay ${bay}: ${picks.toLocaleString("en-US")} picks/week`}</title>
          </rect>
        );
      })}
      <rect
        x={bulkX}
        y={PAD_TOP - 2}
        width={bulkW}
        height={BAYS * (CELL + GAP) + 2}
        rx={5}
        fill="none"
        stroke="#b45309"
        strokeWidth={1.25}
        strokeDasharray="4 3"
        pointerEvents="none"
      />
      <text x={bulkX + bulkW / 2} y={MAP_HEIGHT - 17} textAnchor="middle" fontSize="8" fill="#92400e">
        Bulk
      </text>
      <rect x={x(0) - 2} y={MAP_HEIGHT - 27} width={CELL * 2 + GAP + 4} height={14} rx={3} fill="#1c1b19" />
      <text x={x(0) + CELL + GAP / 2} y={MAP_HEIGHT - 17} textAnchor="middle" fontSize="7.5" fontWeight="600" fill="#ffffff">
        Pack
      </text>
      <text x={PAD_LEFT} y={MAP_HEIGHT - 3} fontSize="7.5" fill="#6b6862">
        Aisles across, bays up. Each cell sums 3 levels.
      </text>
    </svg>
  );
}

export function HeatLegend({ max }: { max: number }) {
  const stops = [0.001, 0.05, 0.15, 0.3, 0.5, 0.75, 1].map((t) => heatColor(max * t, max));
  return (
    <div className="flex items-center justify-center gap-2 text-xs text-stone-600">
      <span className="inline-block h-3 w-3 rounded-sm" style={{ background: EMPTY }} aria-hidden />
      <span>0</span>
      <span aria-hidden className="h-2.5 w-36 rounded-full" style={{ background: `linear-gradient(90deg, ${stops.join(",")})` }} />
      <span>{max.toLocaleString("en-US")} picks/week per bay (square-root scale)</span>
    </div>
  );
}
