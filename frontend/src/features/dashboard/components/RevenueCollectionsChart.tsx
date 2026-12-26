import React, { useState } from 'react';
import { Info, HelpCircle } from 'lucide-react';
import { GlassCard } from '../../../components/ui/GlassCard';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectFinancialChartSeries, FinancialChartBucket } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export const RevenueCollectionsChart: React.FC = () => {
  const { state } = usePlatformStore();
  const [activeCadence, setActiveCadence] = useState<'30d' | '90d' | '12m'>('30d');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const chartData = selectFinancialChartSeries(state, activeCadence);
  const buckets = chartData.buckets;
  const numBuckets = buckets.length;

  // SVG coordinate geometry
  const svgWidth = 640;
  const svgHeight = 200;
  const marginLeft = 60;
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

  // 4 Y-axis ticks (0%, 33%, 66%, 100%)
  const yTicks = [
    { ratio: 1.0, valuePaisa: maxPaisa, y: marginTop },
    { ratio: 0.66, valuePaisa: Math.round(maxPaisa * 0.66), y: marginTop + plotHeight * 0.34 },
    { ratio: 0.33, valuePaisa: Math.round(maxPaisa * 0.33), y: marginTop + plotHeight * 0.67 },
    { ratio: 0, valuePaisa: 0, y: bottomY },
  ];

  // Pick ~5 representative X-axis label indices
  const getXLabelIndices = (): number[] => {
    if (numBuckets <= 5) return buckets.map((_, i) => i);
    const step = (numBuckets - 1) / 4;
    return [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), numBuckets - 1];
  };
  const xLabelIndices = getXLabelIndices();

  // Active hovered bucket details
  const activeBucket: FinancialChartBucket | null =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < numBuckets
      ? buckets[hoveredIndex]
      : null;

  return (
    <GlassCard className="p-5 sm:p-6 flex flex-col justify-between">
      <div>
        {/* Header & Series Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#18191B] tracking-tight">
                Revenue, Collections & Earned Trajectory
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FDF2F5] text-[#B82E69]">
                Live Store Data
              </span>
            </div>
            <p className="text-xs text-[#78616C] mt-0.5">
              Triple-series reconciliation of gross invoiced amount, cleared collections (Cash/Bank/Wallet), and recognized earned subscription revenue
            </p>
          </div>

          {/* Cadence Selector */}
          <div className="p-1 rounded-xl bg-white/80 border border-slate-200/80 inline-flex items-center gap-1 self-start sm:self-auto shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setActiveCadence('30d');
                setHoveredIndex(null);
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeCadence === '30d'
                  ? 'bg-[#B82E69] text-white shadow-xs'
                  : 'text-[#78616C] hover:text-[#18191B]'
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
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeCadence === '90d'
                  ? 'bg-[#B82E69] text-white shadow-xs'
                  : 'text-[#78616C] hover:text-[#18191B]'
              }`}
            >
              3 Months
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCadence('12m');
                setHoveredIndex(null);
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeCadence === '12m'
                  ? 'bg-[#B82E69] text-white shadow-xs'
                  : 'text-[#78616C] hover:text-[#18191B]'
              }`}
            >
              12 Months
            </button>
          </div>
        </div>

        {/* Legend with Window Period Totals */}
        <div className="flex items-center flex-wrap gap-4 sm:gap-6 mb-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-md bg-[#B82E69] shrink-0" />
            <div>
              <span className="font-semibold text-[#18191B]">Gross Invoiced Amount: </span>
              <span className="text-[#B82E69] font-bold tabular-numbers">
                {formatPKR(chartData.totalInvoicedPaisa)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-md bg-emerald-600 shrink-0" />
            <div>
              <span className="font-semibold text-[#18191B]">Cleared Collections (Cash/Bank/Wallet): </span>
              <span className="text-emerald-700 font-bold tabular-numbers">
                {formatPKR(chartData.totalCollectionsPaisa)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-md bg-[#550C2C] shrink-0" />
            <div>
              <span className="font-semibold text-[#18191B]">Recognized Earned Subscription Revenue: </span>
              <span className="text-[#550C2C] font-bold tabular-numbers">
                {formatPKR(chartData.totalEarnedPaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Chart Graphical Container */}
        <div className="w-full rounded-2xl bg-gradient-to-b from-white/90 to-[#FDF8FA]/80 border border-slate-100 p-3 sm:p-4 relative overflow-hidden">
          {!chartData.hasData ? (
            <div className="h-48 sm:h-56 flex flex-col items-center justify-center text-center p-6">
              <HelpCircle className="w-8 h-8 text-[#B82E69]/40 mb-2" />
              <div className="text-sm font-semibold text-[#18191B]">No Financial Records in Window</div>
              <p className="text-xs text-[#78616C] mt-1 max-w-sm">
                No invoices, collections, or subscription delivery records found for the selected {activeCadence} cadence.
              </p>
            </div>
          ) : (
            <div className="relative">
              {/* Interactive SVG Canvas */}
              <svg
                className="w-full h-48 sm:h-56 overflow-visible select-none"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                preserveAspectRatio="none"
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <defs>
                  <linearGradient id="roseTrajectoryGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#B82E69" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#B82E69" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Y-Axis Grid Lines and Labels */}
                {yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={marginLeft}
                      y1={tick.y}
                      x2={svgWidth - marginRight}
                      y2={tick.y}
                      stroke={idx === yTicks.length - 1 ? '#E2E8F0' : '#E2E8F0'}
                      strokeDasharray={idx === yTicks.length - 1 ? undefined : '4 4'}
                      strokeWidth={1}
                      opacity={0.7}
                    />
                    <text
                      x={marginLeft - 8}
                      y={tick.y + 3}
                      textAnchor="end"
                      className="text-[9px] sm:text-[10px] fill-[#78616C] tabular-numbers font-medium"
                    >
                      {tick.valuePaisa >= 10000000
                        ? `PKR ${(tick.valuePaisa / 10000000).toFixed(1)}M`
                        : tick.valuePaisa >= 100000
                        ? `PKR ${Math.round(tick.valuePaisa / 100000)}k`
                        : `PKR ${Math.round(tick.valuePaisa / 100)}`}
                    </text>
                  </g>
                ))}

                {/* Invoiced Area Fill */}
                {invoicedAreaPath && (
                  <path d={invoicedAreaPath} fill="url(#roseTrajectoryGradient)" />
                )}

                {/* Series 1: Invoiced Line */}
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

                {/* Series 2: Cleared Collections Line */}
                {collectionsLinePath && (
                  <path
                    d={collectionsLinePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Series 3: Earned Subscription Line */}
                {earnedLinePath && (
                  <path
                    d={earnedLinePath}
                    fill="none"
                    stroke="#550C2C"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Hover Guide Line and Points */}
                {hoveredIndex !== null && activeBucket && (
                  <g>
                    <line
                      x1={getX(hoveredIndex)}
                      y1={marginTop}
                      x2={getX(hoveredIndex)}
                      y2={bottomY}
                      stroke="#B82E69"
                      strokeDasharray="3 3"
                      strokeWidth="1.5"
                    />
                    {/* Invoiced Dot */}
                    <circle
                      cx={getX(hoveredIndex)}
                      cy={getY(activeBucket.invoicedPaisa)}
                      r={4.5}
                      fill="#B82E69"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    {/* Collections Dot */}
                    <circle
                      cx={getX(hoveredIndex)}
                      cy={getY(activeBucket.collectionsPaisa)}
                      r={4.5}
                      fill="#059669"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    {/* Earned Dot */}
                    <circle
                      cx={getX(hoveredIndex)}
                      cy={getY(activeBucket.earnedPaisa)}
                      r={4}
                      fill="#550C2C"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                  </g>
                )}

                {/* Transparent Column Hover Targets */}
                {buckets.map((_, i) => {
                  const x = getX(i);
                  const colWidth = plotWidth / numBuckets;
                  return (
                    <rect
                      key={i}
                      x={x - colWidth / 2}
                      y={marginTop}
                      width={colWidth}
                      height={plotHeight}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIndex(i)}
                    />
                  );
                })}

                {/* X-Axis Labels */}
                {xLabelIndices.map((idx) => {
                  const bucket = buckets[idx];
                  if (!bucket) return null;
                  const x = getX(idx);
                  const isCurrent = idx === numBuckets - 1;
                  return (
                    <text
                      key={idx}
                      x={x}
                      y={bottomY + 16}
                      textAnchor={idx === 0 ? 'start' : idx === numBuckets - 1 ? 'end' : 'middle'}
                      className={`text-[9px] sm:text-[10px] tabular-numbers font-medium ${
                        isCurrent ? 'fill-[#B82E69] font-bold' : 'fill-[#78616C]'
                      }`}
                    >
                      {bucket.shortLabel} {isCurrent && '(As of)'}
                    </text>
                  );
                })}
              </svg>

              {/* Floating Tooltip Card */}
              {activeBucket && hoveredIndex !== null && (
                <div
                  className="absolute pointer-events-none z-20 top-2 p-2.5 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg text-xs min-w-[200px]"
                  style={{
                    left: `${Math.min(
                      Math.max(10, ((getX(hoveredIndex) - marginLeft) / plotWidth) * 80 + 5),
                      68
                    )}%`,
                  }}
                >
                  <div className="font-bold text-[#18191B] mb-1.5 pb-1 border-b border-slate-100 flex items-center justify-between">
                    <span>{activeBucket.label}</span>
                    {hoveredIndex === numBuckets - 1 && (
                      <span className="text-[10px] text-[#B82E69] font-medium ml-2">
                        (Through {formatDisplayDate(state.simulationSettings.currentDate)})
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[#78616C]">
                        <span className="w-2 h-2 rounded-full bg-[#B82E69]" />
                        Gross Invoiced:
                      </span>
                      <strong className="font-bold text-[#18191B] tabular-numbers">
                        {formatPKR(activeBucket.invoicedPaisa)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[#78616C]">
                        <span className="w-2 h-2 rounded-full bg-[#059669]" />
                        Cleared Collections:
                      </span>
                      <strong className="font-bold text-[#059669] tabular-numbers">
                        {formatPKR(activeBucket.collectionsPaisa)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[#78616C]">
                        <span className="w-2 h-2 rounded-full bg-[#550C2C]" />
                        Recognized Earned:
                      </span>
                      <strong className="font-bold text-[#550C2C] tabular-numbers">
                        {formatPKR(activeBucket.earnedPaisa)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-xs text-[#78616C]">
        <Info className="w-3.5 h-3.5 text-[#B82E69] shrink-0" />
        <span>
          Values strictly synchronize with simulated platform state, asset bank ledgers, and accrual service delivery windows (simulated master admin environment).
        </span>
      </div>
    </GlassCard>
  );
};
