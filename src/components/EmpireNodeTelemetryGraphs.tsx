import { useId, useMemo, useState } from 'react';
import type { PointerEvent } from 'react';
import { Activity, Pause, Play, RefreshCw } from 'lucide-react';

export interface NodeChannelSample {
  latencyMs: number;
  packetLossPct: number;
  cpuLoadPct: number;
  reachable: boolean;
}

export interface EmpireTelemetryTimelinePoint {
  ts: string;
  sampledAt: string;
  cybertronia: NodeChannelSample;
  excalibur: NodeChannelSample;
  s26: NodeChannelSample;
  hostCpuCores: number;
  hostMemUsedPct: number;
}

type TelemetryMetricFocus = 'all' | 'latency' | 'loss' | 'cpu';

interface EmpireNodeTelemetryGraphsProps {
  history: EmpireTelemetryTimelinePoint[];
  cybertroniaLabel: string;
  excaliburLabel: string;
  s26Label: string;
  polling: boolean;
  samplingBusy: boolean;
  intervalMs: number;
  errorText: string | null;
  onTogglePolling: () => void;
  onChangeInterval: (ms: number) => void;
  onSampleNow: () => void;
}

interface ChartSeriesConfig {
  id: string;
  label: string;
  stroke: string;
  dashed?: boolean;
  values: number[];
}

function buildPolylinePoints(
  values: number[],
  width: number,
  height: number,
  minVal: number,
  maxVal: number,
  padX: number,
  padY: number,
): { x: number; y: number; value: number }[] {
  if (values.length === 0) return [];
  const span = Math.max(0.0001, maxVal - minVal);
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);
  return values.map((value, idx) => {
    const ratioX = values.length === 1 ? 0.5 : idx / (values.length - 1);
    const clamped = Math.max(minVal, Math.min(maxVal, value));
    const ratioY = (clamped - minVal) / span;
    return {
      x: padX + ratioX * innerW,
      y: padY + (1 - ratioY) * innerH,
      value,
    };
  });
}

function formatMetricStat(val: number | undefined, unit: string, decimals = 1): string {
  if (val === undefined || Number.isNaN(val)) return '—';
  const rounded = decimals === 0 ? Math.round(val) : Math.round(val * 10) / 10;
  return `${rounded}${unit}`;
}

function TelemetrySvgGraph({
  title,
  unit,
  decimals = 1,
  minDomain,
  maxDomain,
  warningThreshold,
  timestamps,
  series,
  hoverIndex,
  onHoverIndex,
  expanded,
}: {
  title: string;
  unit: string;
  decimals?: number;
  minDomain: number;
  maxDomain: number;
  warningThreshold?: number;
  timestamps: string[];
  series: ChartSeriesConfig[];
  hoverIndex: number | null;
  onHoverIndex: (idx: number | null) => void;
  expanded: boolean;
}) {
  const gradId = useId().replace(/:/g, '');
  const width = 420;
  const height = expanded ? 210 : 156;
  const padX = 12;
  const padY = 14;

  const sampleCount = timestamps.length;
  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < sampleCount
      ? hoverIndex
      : Math.max(0, sampleCount - 1);

  const primarySeries = series[0];
  const allValues = series.flatMap((s) => s.values);
  const computedMax = useMemo(() => {
    if (allValues.length === 0) return maxDomain;
    const peak = Math.max(...allValues);
    if (maxDomain === 100) return 100;
    return Math.max(maxDomain, Math.ceil((peak * 1.2) / 5) * 5);
  }, [allValues, maxDomain]);

  const seriesPoints = useMemo(
    () =>
      series.map((s) => ({
        ...s,
        points: buildPolylinePoints(s.values, width, height, minDomain, computedMax, padX, padY),
      })),
    [series, width, height, minDomain, computedMax],
  );

  const areaPath = useMemo(() => {
    const pts = seriesPoints[0]?.points ?? [];
    if (pts.length < 2) return '';
    const baseline = height - padY;
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `${line} L${pts[pts.length - 1].x.toFixed(1)},${baseline} L${pts[0].x.toFixed(1)},${baseline} Z`;
  }, [seriesPoints, height, padY]);

  const warnY = useMemo(() => {
    if (warningThreshold === undefined) return null;
    const span = Math.max(0.0001, computedMax - minDomain);
    const ratio = (warningThreshold - minDomain) / span;
    if (ratio < 0 || ratio > 1) return null;
    return padY + (1 - ratio) * (height - padY * 2);
  }, [warningThreshold, computedMax, minDomain, height, padY]);

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (sampleCount === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const padRatio = padX / width;
    const norm = Math.max(0, Math.min(1, (relX - padRatio) / Math.max(0.01, 1 - padRatio * 2)));
    const idx = sampleCount === 1 ? 0 : Math.round(norm * (sampleCount - 1));
    onHoverIndex(Math.max(0, Math.min(sampleCount - 1, idx)));
  };

  const crosshairX =
    sampleCount > 0 && seriesPoints[0]?.points[activeIdx]
      ? seriesPoints[0].points[activeIdx].x
      : null;

  const midValue = Math.round(((minDomain + computedMax) / 2) * 10) / 10;

  return (
    <div className="bg-[#0b1017] border border-white/12 p-4 flex flex-col justify-between gap-3">
      {/* Header & Live Readout */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-neutral-300">{title}</div>
          <div className="font-mono text-[11px] text-neutral-500 tabular-nums mt-0.5">
            {timestamps[activeIdx] ? `Sample ${timestamps[activeIdx]}` : 'Awaiting first sample'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
          {series.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-[2px] shrink-0"
                style={{
                  backgroundColor: s.stroke,
                  borderBottom: s.dashed ? `1px dashed ${s.stroke}` : undefined,
                }}
              />
              <span className="text-neutral-400">{s.label}</span>
              <span className="font-semibold text-white">
                {formatMetricStat(s.values[activeIdx], unit, decimals)}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* SVG Plot */}
      <div className="relative bg-[#070a10] border border-white/8">
        {sampleCount === 0 ? (
          <div className="h-[156px] flex items-center justify-center font-mono text-xs text-neutral-500">
            Collecting telemetry stream…
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block cursor-crosshair select-none"
            onPointerMove={handlePointerMove}
            onPointerLeave={() => onHoverIndex(null)}
            role="img"
            aria-label={`${title} live telemetry graph`}
          >
            <defs>
              <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={primarySeries.stroke} stopOpacity="0.22" />
                <stop offset="100%" stopColor={primarySeries.stroke} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((step) => {
              const y = padY + step * (height - padY * 2);
              return (
                <line
                  key={step}
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Optional warning threshold line */}
            {warnY !== null && (
              <line
                x1={padX}
                x2={width - padX}
                y1={warnY}
                y2={warnY}
                stroke="rgba(245,158,11,0.45)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            )}

            {/* Primary gradient area fill */}
            {areaPath && <path d={areaPath} fill={`url(#area-${gradId})`} />}

            {/* Multi-node polylines */}
            {seriesPoints.map((s) => {
              if (s.points.length === 0) return null;
              if (s.points.length === 1) {
                const pt = s.points[0];
                return <circle key={s.id} cx={pt.x} cy={pt.y} r="3" fill={s.stroke} />;
              }
              const pointsAttr = s.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
              return (
                <polyline
                  key={s.id}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth={s.dashed ? '1.6' : '2'}
                  strokeDasharray={s.dashed ? '4 3' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pointsAttr}
                />
              );
            })}

            {/* Interactive hairline crosshair */}
            {crosshairX !== null && (
              <line
                x1={crosshairX}
                x2={crosshairX}
                y1={padY - 4}
                y2={height - padY + 4}
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
              />
            )}

            {/* Active sample point markers */}
            {seriesPoints.map((s) => {
              const pt = s.points[activeIdx];
              if (!pt) return null;
              return (
                <circle
                  key={`${s.id}-marker`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  fill="#070a10"
                  stroke={s.stroke}
                  strokeWidth="2"
                />
              );
            })}

            {/* Y-axis scale labels */}
            <text x={padX + 2} y={padY + 9} fill="rgba(163,163,163,0.75)" fontSize="9" fontFamily="monospace">
              {computedMax}
              {unit}
            </text>
            <text
              x={padX + 2}
              y={height / 2 + 3}
              fill="rgba(163,163,163,0.55)"
              fontSize="9"
              fontFamily="monospace"
            >
              {midValue}
              {unit}
            </text>
            <text
              x={padX + 2}
              y={height - padY - 3}
              fill="rgba(163,163,163,0.75)"
              fontSize="9"
              fontFamily="monospace"
            >
              {minDomain}
              {unit}
            </text>
          </svg>
        )}
      </div>

      {/* Footer Peak / Average Bounds */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-neutral-400 tabular-nums border-t border-white/8 pt-2">
        {series.map((s) => {
          const avg =
            s.values.length > 0
              ? s.values.reduce((acc, v) => acc + v, 0) / s.values.length
              : undefined;
          const peak = s.values.length > 0 ? Math.max(...s.values) : undefined;
          return (
            <span key={`${s.id}-stat`}>
              <span style={{ color: s.stroke }}>{s.label}</span> avg {formatMetricStat(avg, unit, decimals)} · peak{' '}
              {formatMetricStat(peak, unit, decimals)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function EmpireNodeTelemetryGraphs({
  history,
  cybertroniaLabel,
  excaliburLabel,
  s26Label,
  polling,
  samplingBusy,
  intervalMs,
  errorText,
  onTogglePolling,
  onChangeInterval,
  onSampleNow,
}: EmpireNodeTelemetryGraphsProps) {
  const [focus, setFocus] = useState<TelemetryMetricFocus>('all');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const latest = history[history.length - 1] ?? null;
  const timestamps = useMemo(() => history.map((h) => h.ts), [history]);

  const latencySeries: ChartSeriesConfig[] = useMemo(
    () => [
      {
        id: 'cybertronia-lat',
        label: cybertroniaLabel,
        stroke: '#d4af37',
        values: history.map((h) => h.cybertronia.latencyMs),
      },
      {
        id: 'excalibur-lat',
        label: excaliburLabel,
        stroke: '#38bdf8',
        dashed: true,
        values: history.map((h) => h.excalibur.latencyMs),
      },
      {
        id: 's26-lat',
        label: s26Label,
        stroke: '#10b981',
        values: history.map((h) => h.s26.latencyMs),
      },
    ],
    [history, cybertroniaLabel, excaliburLabel, s26Label],
  );

  const packetLossSeries: ChartSeriesConfig[] = useMemo(
    () => [
      {
        id: 'cybertronia-loss',
        label: cybertroniaLabel,
        stroke: '#d4af37',
        values: history.map((h) => h.cybertronia.packetLossPct),
      },
      {
        id: 'excalibur-loss',
        label: excaliburLabel,
        stroke: '#38bdf8',
        dashed: true,
        values: history.map((h) => h.excalibur.packetLossPct),
      },
      {
        id: 's26-loss',
        label: s26Label,
        stroke: '#10b981',
        values: history.map((h) => h.s26.packetLossPct),
      },
    ],
    [history, cybertroniaLabel, excaliburLabel, s26Label],
  );

  const cpuSeries: ChartSeriesConfig[] = useMemo(
    () => [
      {
        id: 'cybertronia-cpu',
        label: cybertroniaLabel,
        stroke: '#d4af37',
        values: history.map((h) => h.cybertronia.cpuLoadPct),
      },
      {
        id: 'excalibur-cpu',
        label: excaliburLabel,
        stroke: '#38bdf8',
        dashed: true,
        values: history.map((h) => h.excalibur.cpuLoadPct),
      },
      {
        id: 's26-cpu',
        label: s26Label,
        stroke: '#10b981',
        values: history.map((h) => h.s26.cpuLoadPct),
      },
    ],
    [history, cybertroniaLabel, excaliburLabel, s26Label],
  );

  return (
    <section aria-label="Live Telemetry Graphs for Cybertronia and Excalibur S26" className="space-y-3">
      {/* Telemetry Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
            <span className="text-[#d4af37]">Node Telemetry Graphs</span>
            <span className="text-neutral-600" aria-hidden="true">·</span>
            <span className={polling ? 'text-emerald-400' : 'text-amber-300'}>
              {polling ? `● Streaming ${(intervalMs / 1000).toFixed(1)}s` : 'Paused'}
            </span>
            {latest && (
              <>
                <span className="text-neutral-600" aria-hidden="true">·</span>
                <span className="text-neutral-400 tabular-nums">
                  {latest.hostCpuCores} vCPU · RAM {latest.hostMemUsedPct}% · {history.length} samples
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-neutral-400 mt-0.5">
            Live ping latency, packet loss, and host CPU utilization across {cybertroniaLabel}, {excaliburLabel}, and {s26Label}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric Channel Filter */}
          <div
            role="group"
            aria-label="Filter telemetry metric graphs"
            className="flex items-center p-0.5 bg-[#080b10] border border-white/12"
          >
            {(
              [
                ['all', 'All Graphs'],
                ['latency', 'Latency'],
                ['loss', 'Packet Loss'],
                ['cpu', 'CPU Load'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFocus(id)}
                className={`px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focus === id
                    ? 'bg-[#172131] text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Sampling Cadence */}
          <div
            role="group"
            aria-label="Telemetry polling interval"
            className="flex items-center p-0.5 bg-[#080b10] border border-white/12 font-mono"
          >
            {[1500, 2500, 5000].map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => onChangeInterval(ms)}
                className={`px-2 py-1 text-[11px] tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  intervalMs === ms
                    ? 'bg-emerald-950/70 text-emerald-300'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {(ms / 1000).toFixed(1)}s
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePolling}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0c1118] hover:bg-[#141d29] text-neutral-200 border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {polling ? (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-300" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                Resume
              </>
            )}
          </button>

          <button
            type="button"
            disabled={samplingBusy}
            onClick={onSampleNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#101722] hover:bg-[#172233] text-[#d4af37] border border-[#d4af37]/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${samplingBusy ? 'animate-spin' : ''}`} />
            {samplingBusy ? 'Sampling…' : 'Sample Now'}
          </button>
        </div>
      </div>

      {errorText && (
        <div className="px-3 py-2 border border-amber-500/35 bg-amber-950/25 font-mono text-[11px] text-amber-200">
          Telemetry notice: {errorText}
        </div>
      )}

      {/* Side-by-Side Live KPI Strip: Cybertronia vs Excalibur & S26 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {[
          {
            title: cybertroniaLabel,
            sub: 'Bare-Metal PWA Host',
            accent: '#d4af37',
            sample: latest?.cybertronia,
            statusLabel: latest?.cybertronia.reachable ? '● Nominal' : '▲ Probing',
          },
          {
            title: excaliburLabel,
            sub: 'Authority Gate & HSM',
            accent: '#38bdf8',
            sample: latest?.excalibur,
            statusLabel: latest?.excalibur.reachable ? '● Armed' : '▲ Standby',
          },
          {
            title: s26Label,
            sub: 'Tailscale Edge Command',
            accent: '#10b981',
            sample: latest?.s26,
            statusLabel: latest?.s26.reachable ? '● Tailnet Live' : '▲ Off-Tailnet / Peer Standby',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="bg-[#0b1017] border border-white/12 px-4 py-3 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 shrink-0" style={{ color: card.accent }} />
                <span className="font-display text-sm font-semibold text-white truncate">
                  {card.title}
                </span>
              </div>
              <div className="text-[11px] text-neutral-400 mt-0.5 truncate">
                {card.sub} ·{' '}
                <span className={card.sample?.reachable ? 'text-emerald-400' : 'text-amber-300'}>
                  {card.statusLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 font-mono text-right tabular-nums shrink-0">
              <div>
                <div className="text-[10px] text-neutral-500 uppercase">Ping</div>
                <div className="text-xs font-semibold text-white">
                  {formatMetricStat(card.sample?.latencyMs, 'ms')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-neutral-500 uppercase">Loss</div>
                <div
                  className={`text-xs font-semibold ${
                    (card.sample?.packetLossPct ?? 0) > 20
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {formatMetricStat(card.sample?.packetLossPct, '%', 0)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-neutral-500 uppercase">CPU</div>
                <div className="text-xs font-semibold text-cyan-300">
                  {formatMetricStat(card.sample?.cpuLoadPct, '%')}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Synchronized SVG Telemetry Line & Area Graphs */}
      <div
        className={`grid gap-3 ${
          focus === 'all' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'
        }`}
      >
        {(focus === 'all' || focus === 'latency') && (
          <TelemetrySvgGraph
            title="Ping Latency (ms)"
            unit="ms"
            decimals={1}
            minDomain={0}
            maxDomain={40}
            warningThreshold={35}
            timestamps={timestamps}
            series={latencySeries}
            hoverIndex={hoverIndex}
            onHoverIndex={setHoverIndex}
            expanded={focus === 'latency'}
          />
        )}

        {(focus === 'all' || focus === 'loss') && (
          <TelemetrySvgGraph
            title="Packet Loss (%)"
            unit="%"
            decimals={0}
            minDomain={0}
            maxDomain={100}
            warningThreshold={20}
            timestamps={timestamps}
            series={packetLossSeries}
            hoverIndex={hoverIndex}
            onHoverIndex={setHoverIndex}
            expanded={focus === 'loss'}
          />
        )}

        {(focus === 'all' || focus === 'cpu') && (
          <TelemetrySvgGraph
            title="CPU Load (%)"
            unit="%"
            decimals={1}
            minDomain={0}
            maxDomain={100}
            warningThreshold={80}
            timestamps={timestamps}
            series={cpuSeries}
            hoverIndex={hoverIndex}
            onHoverIndex={setHoverIndex}
            expanded={focus === 'cpu'}
          />
        )}
      </div>
    </section>
  );
}
