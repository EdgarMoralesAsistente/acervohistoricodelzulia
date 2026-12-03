import type { ReportChartSpec } from '../../utils/reportPdf';

interface ReportChartsSectionProps {
  charts: ReportChartSpec[];
}

function DonutChartSvg({ chart }: { chart: ReportChartSpec }) {
  const nonZero = chart.data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) {
    return (
      <div className="py-10 text-center text-xs text-[#4A5568]">
        Sin datos disponibles para graficar en el período seleccionado.
      </div>
    );
  }

  const size = 148;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offsetAccumulator = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={chart.title}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#F1F0EC"
            strokeWidth={strokeWidth}
          />
          {nonZero.map((item) => {
            const fraction = item.value / total;
            const dashLength = fraction * circumference;
            const dashOffset = -offsetAccumulator * circumference;
            offsetAccumulator += fraction;
            return (
              <circle
                key={item.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums leading-none">
            {total}
          </span>
          <span className="mt-1 text-[10px] uppercase tracking-wider text-[#4A5568]">
            {chart.unitLabel}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-xs">
        {chart.data.slice(0, 6).map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <li
              key={item.label}
              className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F1F0EC] last:border-b-0 last:pb-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="text-[#1A1A1A] truncate" title={item.label}>
                  {item.label}
                </span>
              </div>
              <span className="font-mono font-semibold text-[#0F2C59] tabular-nums whitespace-nowrap">
                {item.value}{' '}
                <span className="text-[11px] font-normal text-[#4A5568]">
                  ({pct}%)
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HorizontalBarChart({
  chart,
  maxItems = 6,
}: {
  chart: ReportChartSpec;
  maxItems?: number;
}) {
  const items = chart.data.slice(0, maxItems);
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  if (items.length === 0 || items.every((i) => i.value === 0)) {
    return (
      <div className="py-10 text-center text-xs text-[#4A5568]">
        Sin datos disponibles para graficar en el período seleccionado.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = item.value > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#1A1A1A] font-medium truncate" title={item.label}>
                {item.label}
              </span>
              <span className="font-mono font-semibold text-[#0F2C59] tabular-nums whitespace-nowrap">
                {item.value}
                {item.hint ? (
                  <span className="ml-1.5 text-[11px] font-normal text-[#4A5568]">
                    · {item.hint}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#F1F0EC] rounded overflow-hidden">
              <div
                className="h-full rounded transition-all duration-300"
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: item.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function VerticalBarChartSvg({ chart }: { chart: ReportChartSpec }) {
  const items = chart.data.slice(0, 8);
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  if (items.length === 0 || items.every((i) => i.value === 0)) {
    return (
      <div className="py-10 text-center text-xs text-[#4A5568]">
        Sin datos disponibles para graficar en el período seleccionado.
      </div>
    );
  }

  const width = 460;
  const height = 180;
  const padLeft = 34;
  const padRight = 12;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / items.length;
  const barW = Math.min(36, slotW * 0.56);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto min-w-[300px]"
        role="img"
        aria-label={chart.title}
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH * (1 - ratio);
          const tickVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#4A5568"
                fontFamily="IBM Plex Mono, monospace"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {items.map((item, idx) => {
          const bx = padLeft + idx * slotW + (slotW - barW) / 2;
          const barH = item.value > 0 ? Math.max(4, (item.value / maxVal) * plotH) : 0;
          const by = padTop + plotH - barH;
          const shortLabel =
            item.label.length > 12 ? `${item.label.slice(0, 11)}…` : item.label;

          return (
            <g key={item.label}>
              <rect
                x={bx}
                y={by}
                width={barW}
                height={barH}
                rx="3"
                fill={item.color}
              />
              <text
                x={bx + barW / 2}
                y={Math.max(12, by - 5)}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="#0F2C59"
                fontFamily="IBM Plex Mono, monospace"
              >
                {item.value}
              </text>
              <text
                x={bx + barW / 2}
                y={padTop + plotH + 16}
                textAnchor="middle"
                fontSize="10"
                fill="#4A5568"
              >
                {shortLabel}
              </text>
              {item.hint && (
                <text
                  x={bx + barW / 2}
                  y={padTop + plotH + 28}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#94A3B8"
                >
                  {item.hint.slice(0, 13)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ReportChartsSection({ charts }: ReportChartsSectionProps) {
  if (charts.length === 0) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {charts.map((chart, index) => {
        const spanFull = charts.length % 2 === 1 && index === charts.length - 1;
        return (
          <div
            key={chart.id}
            className={`bg-white border border-[#E2E8F0] rounded-md overflow-hidden flex flex-col justify-between ${
              spanFull ? 'lg:col-span-2' : ''
            }`}
          >
            <div className="px-4 py-3 bg-[#F9F9F7] border-b border-[#E2E8F0]">
              <h4 className="font-serif text-sm font-semibold text-[#0F2C59]">
                {chart.title}
              </h4>
              <p className="text-[11px] text-[#4A5568] mt-0.5">{chart.subtitle}</p>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-center">
              {chart.kind === 'donut' && <DonutChartSvg chart={chart} />}
              {chart.kind === 'hbar' && (
                <HorizontalBarChart chart={chart} maxItems={spanFull ? 8 : 6} />
              )}
              {chart.kind === 'vbar' && <VerticalBarChartSvg chart={chart} />}
            </div>

            {chart.insight && (
              <div className="px-4 py-2 bg-[#F9F9F7]/70 border-t border-[#E2E8F0] text-[11px] text-[#4A5568] italic">
                {chart.insight}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
