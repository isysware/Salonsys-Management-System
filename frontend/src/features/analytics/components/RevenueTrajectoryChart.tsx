import React, { useState } from 'react';
import { TrendingUp, HelpCircle } from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectFinancialChartSeries, FinancialChartBucket } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export const RevenueTrajectoryChart: React.FC = () => {
  const { state } = usePlatformStore();
  const [activeCadence, setActiveCadence] = useState<'30d' | '90d' | '12m'>('30d');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const chartData = selectFinancialChartSeries(state, activeCadence);
  const buckets = chartData.buckets;
  const numBuckets = buckets.length;

  // SVG coordinate geometry
  const svgWidth = 640;
  const svgHeight = 220;
  const marginLeft = 65;
  const marginRight = 20;
  const marginTop = 20;
  const marginBottom = 30;

  const plotWidth = svgWidth - marginLeft - marginRight;
  const plotHeight = svgHeight - marginTop - marginBottom;
  const maxPaisa = chartData.maxPaisa;

  const getX = (index: number) => {
    if (numBuckets <= 1) return marginLeft + plotWidth / 2;
    return marginLeft + (index / (numBuckets - 1)) * plotWidth;
  };

  const getY = (paisa: number) => {
    if (maxPaisa <= 0) return marginTop + plotHeight;
    const clamped = Math.max(0, Math.min(maxPaisa, paisa));
    return marginTop + plotHeight - (clamped / maxPaisa) * plotHeight;
  };

  // Build SVG paths
  const invoicedPoints = buckets.map((b, i) => `${getX(i)},${getY(b.invoicedPaisa)}`);
  const collectionsPoints = buckets.map((b, i) => `${getX(i)},${getY(b.collectionsPaisa)}`);
  const earnedPoints = buckets.map((b, i) => `${getX(i)},${getY(b.earnedPaisa)}`);

  const invoicedLinePath = invoicedPoints.length > 0 ? `M ${invoicedPoints.join(' L ')}` : '';
  const collectionsLinePath = collectionsPoints.length > 0 ? `M ${collectionsPoints.join(' L ')}` : '';
  const earnedLinePath = earnedPoints.length > 0 ? `M ${earnedPoints.join(' L ')}` : '';

  const bottomY = marginTop + plotHeight;
  const invoicedAreaPath =
    invoicedPoints.length > 0
      ? `M ${getX(0)},${bottomY} L ${invoicedPoints.join(' L ')} L ${getX(numBuckets - 1)},${bottomY} Z`
      : '';

  // 4 Y-axis ticks
  const yTicks = [
    { ratio: 1.0, valuePaisa: maxPaisa, y: marginTop },
    { ratio: 0.66, valuePaisa: Math.round(maxPaisa * 0.66), y: marginTop + plotHeight * 0.34 },
    { ratio: 0.33, valuePaisa: Math.round(maxPaisa * 0.33), y: marginTop + plotHeight * 0.67 },
    { ratio: 0, valuePaisa: 0, y: bottomY },
  ];

  // Pick ~5 X-axis label indices
  const getXLabelIndices = (): number[] => {
    if (numBuckets <= 5) return buckets.map((_, i) => i);
    const step = (numBuckets - 1) / 4;
    return [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), numBuckets - 1];
  };
  const xLabelIndices = getXLabelIndices();

  // Active hovered bucket
  const activeBucket: FinancialChartBucket | null =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < numBuckets
      ? buckets[hoveredIndex]
      : null;

  return (
    <div className="bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/60 backdrop-blur-2xl ring-1 ring-inset ring-white/80 rounded-2xl border border-white/70 p-5 shadow-[0_8px_24px_rgba(24,25,27,0.05)] transition-all duration-300 flex flex-col justify-between font-sans">
      <div>
        {/* Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#9D2558]" />
                <span>Revenue, Collections &amp; Invoiced Trajectory</span>
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-50 text-[#9D2558] border border-rose-200">
                Triple-Series
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Reconciles gross invoiced amounts, cleared collections (Cash/Bank/Wallets), and recognized accrual subscription revenue
            </p>
          </div>

          {/* Cadence Selector */}
          <div className="p-1 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex items-center gap-1 self-start sm:self-auto text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setActiveCadence('30d');
                setHoveredIndex(null);
              }}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                activeCadence === '30d'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              30 Days
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCadence('90d');
                setHoveredIndex(null);
              }}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                activeCadence === '90d'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              90 Days
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCadence('12m');
                setHoveredIndex(null);
              }}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                activeCadence === '12m'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              12 Months
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold mb-3 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B82E69]" />
            <span className="text-slate-700">Gross Invoiced (Billed)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
            <span className="text-slate-700">Cleared Collections</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#6366F1]" />
            <span className="text-slate-700">Recognized SaaS Revenue</span>
          </div>
        </div>

        {/* Responsive Vector SVG Chart */}
        <div className="relative w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto overflow-visible select-none"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <defs>
              <linearGradient id="analyticsInvoicedGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B82E69" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#B82E69" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines */}
            {yTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={marginLeft}
                  y1={tick.y}
                  x2={svgWidth - marginRight}
                  y2={tick.y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={marginLeft - 8}
                  y={tick.y + 3}
                  textAnchor="end"
                  className="text-[10px] fill-slate-400 font-mono tabular-nums"
                >
                  PKR {(tick.valuePaisa / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </text>
              </g>
            ))}

            {/* Invoiced Area Fill */}
            {invoicedAreaPath && <path d={invoicedAreaPath} fill="url(#analyticsInvoicedGradient)" />}

            {/* Series Lines */}
            {invoicedLinePath && (
              <path
                d={invoicedLinePath}
                fill="none"
                stroke="#B82E69"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {collectionsLinePath && (
              <path
                d={collectionsLinePath}
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {earnedLinePath && (
              <path
                d={earnedLinePath}
                fill="none"
                stroke="#6366F1"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Interactive Vertical Guide Line */}
            {hoveredIndex !== null && (
              <line
                x1={getX(hoveredIndex)}
                y1={marginTop}
                x2={getX(hoveredIndex)}
                y2={bottomY}
                stroke="#94A3B8"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            )}

            {/* Interactive Data Points & Hover Targets */}
            {buckets.map((b, i) => {
              const cx = getX(i);
              const isHovered = hoveredIndex === i;

              return (
                <g key={i}>
                  {/* Invisible broad click/hover hit area */}
                  <rect
                    x={cx - (plotWidth / numBuckets) / 2}
                    y={marginTop}
                    width={plotWidth / numBuckets}
                    height={plotHeight}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(i)}
                  />

                  {/* Highlight dots on hover */}
                  {isHovered && (
                    <>
                      <circle cx={cx} cy={getY(b.invoicedPaisa)} r="4.5" fill="#B82E69" stroke="#fff" strokeWidth="2" />
                      <circle cx={cx} cy={getY(b.collectionsPaisa)} r="4.5" fill="#10B981" stroke="#fff" strokeWidth="2" />
                      <circle cx={cx} cy={getY(b.earnedPaisa)} r="4.5" fill="#6366F1" stroke="#fff" strokeWidth="2" />
                    </>
                  )}
                </g>
              );
            })}

            {/* X-axis Labels */}
            {xLabelIndices.map((idx) => {
              const b = buckets[idx];
              if (!b) return null;
              return (
                <text
                  key={idx}
                  x={getX(idx)}
                  y={bottomY + 16}
                  textAnchor="middle"
                  className="text-[10px] fill-slate-400 font-mono"
                >
                  {formatDisplayDate(b.startDate)}
                </text>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Hover Tooltip Card */}
      <div className="mt-3 p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        {activeBucket ? (
          <>
            <div>
              <span className="font-bold text-slate-800">
                Period: {formatDisplayDate(activeBucket.startDate)} – {formatDisplayDate(activeBucket.endDate)}
              </span>
              <p className="text-[11px] text-slate-500">
                Invoiced: <strong className="text-rose-700">{formatPKR(activeBucket.invoicedPaisa)}</strong> • Collections:{' '}
                <strong className="text-emerald-700">{formatPKR(activeBucket.collectionsPaisa)}</strong> • Recognized:{' '}
                <strong className="text-indigo-700">{formatPKR(activeBucket.earnedPaisa)}</strong>
              </p>
            </div>
            <div className="text-[11px] font-bold text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 self-start sm:self-auto">
              Realization:{' '}
              {activeBucket.invoicedPaisa > 0
                ? `${Math.round((activeBucket.collectionsPaisa / activeBucket.invoicedPaisa) * 100)}%`
                : '100%'}
            </div>
          </>
        ) : (
          <div className="text-slate-400 text-[11px] italic">
            Hover over any chart coordinates to inspect exact period metrics and collection variances.
          </div>
        )}
      </div>
    </div>
  );
};
