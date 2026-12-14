import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics } from '../engine/types';
import { formatInt, formatPct, formatScore } from '../utils/formatters';

interface CustomerReviewsViewProps {
  analytics: ComputedAnalytics;
}

export function CustomerReviewsView({ analytics }: CustomerReviewsViewProps) {
  const { reviewAnalytics } = analytics;
  const pos = reviewAnalytics.sentimentGroups.find((g) => g.group === 'Positive (4-5)');
  const neu = reviewAnalytics.sentimentGroups.find((g) => g.group === 'Neutral (3)');
  const neg = reviewAnalytics.sentimentGroups.find((g) => g.group === 'Negative (1-2)');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Customer Review Analytics</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Rating distribution, longitudinal satisfaction trends, delivery-SLA correlation, and review comment themes.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Average Review Score"
          value={`${formatScore(reviewAnalytics.avgReviewScore)} / 5.0`}
          subtext={`${formatInt(reviewAnalytics.totalReviews)} total reviews`}
          tone={reviewAnalytics.avgReviewScore >= 4.0 ? 'positive' : 'warning'}
          definition="Mean review_score across available review records in filtered scope."
        />
        <KpiCard
          label="Positive Reviews (4–5)"
          value={formatPct(pos?.share ?? 0)}
          subtext={`${formatInt(pos?.count ?? 0)} reviews`}
          tone="positive"
          definition="Share of review records with review_score of 4 or 5."
        />
        <KpiCard
          label="Neutral Reviews (3)"
          value={formatPct(neu?.share ?? 0)}
          subtext={`${formatInt(neu?.count ?? 0)} reviews`}
          definition="Share of review records with review_score equal to 3."
        />
        <KpiCard
          label="Negative Reviews (1–2)"
          value={formatPct(neg?.share ?? 0)}
          subtext={`${formatInt(neg?.count ?? 0)} reviews`}
          tone={(neg?.share ?? 0) > 15 ? 'danger' : 'neutral'}
          definition="Share of review records with review_score of 1 or 2."
        />
        <KpiCard
          label="Written Comments"
          value={formatInt(reviewAnalytics.reviewsWithComments)}
          subtext={
            reviewAnalytics.totalReviews > 0
              ? `${((reviewAnalytics.reviewsWithComments / reviewAnalytics.totalReviews) * 100).toFixed(1)}% response rate`
              : undefined
          }
          definition="Review records containing a non-empty review_comment_title or review_comment_message."
        />
      </div>

      {/* Distribution + Monthly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Review Score Distribution (1–5)"
          subtitle="Rating counts by star score"
          exportName="review-score-distribution"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={reviewAnalytics.scoreDistribution.map((d) => ({
                ...d,
                label: `${d.score} Star${d.score > 1 ? 's' : ''}`,
              }))}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Reviews']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {reviewAnalytics.scoreDistribution.map((entry) => (
                  <Cell
                    key={entry.score}
                    fill={
                      entry.score >= 4 ? '#16a34a' : entry.score === 3 ? '#d97706' : '#dc2626'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Review Score Trend Over Time"
          subtitle="Monthly average review score"
          exportName="monthly-review-score"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={reviewAnalytics.monthlyReviews} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis domain={[1, 5]} tick={{ fontSize: 11, fill: '#64748b' }} width={36} />
              <Tooltip
                formatter={(val) => [formatScore(Number(val)), 'Avg Score']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Line
                type="monotone"
                dataKey="avgScore"
                stroke="#1e3a5f"
                strokeWidth={2}
                dot={{ r: 3, fill: '#1e3a5f' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Review Score by Delivery Performance + Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Review Score by Delivery Performance"
          subtitle="Observed rating comparison across fulfillment outcomes (correlation, not causal proof)"
          exportName="review-by-delivery"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={reviewAnalytics.reviewByDeliveryStatus} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis domain={[0, 5]} tick={{ fontSize: 11, fill: '#64748b' }} width={36} />
              <Tooltip
                formatter={(val) => [formatScore(Number(val)), 'Avg Review Score']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="avgScore" radius={[4, 4, 0, 0]}>
                {reviewAnalytics.reviewByDeliveryStatus.map((entry) => (
                  <Cell
                    key={entry.bucket}
                    fill={
                      entry.bucket === 'Delivered On-Time'
                        ? '#16a34a'
                        : entry.bucket === 'Delivered Late'
                          ? '#dc2626'
                          : '#64748b'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Average Review Score by Category (Top 10 by Volume)"
          subtitle="Category customer satisfaction comparison"
          exportName="review-by-category"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.categoryStats.filter((c) => c.avgReviewScore !== null).slice(0, 10)}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" domain={[0, 5]} tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
              <Tooltip
                formatter={(val) => [formatScore(Number(val)), 'Avg Review Score']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="avgReviewScore" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Review Comment Analysis (Explicit Heuristic Labeling) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Comment Keyword Indicators</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rule-based bilingual lexicon scan (heuristic indicator only — not ground-truth NLP sentiment)
            </p>
          </div>
          {reviewAnalytics.commentThemes.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">No written comments matched keyword lexicon in current filter scope.</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {reviewAnalytics.commentThemes.map((t) => (
                <div key={t.theme} className="px-5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">"{t.theme}"</div>
                    <div
                      className={`text-[11px] ${
                        t.heuristicLabel === 'Positive Indicator' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {t.heuristicLabel}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-slate-900">{formatInt(t.mentions)} hits</div>
                    <div className="text-[11px] text-slate-500">Avg {formatScore(t.avgScoreWhenMentioned)}★</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Sample Review Comments</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unmodified customer comments paired with star rating and delivery SLA outcome
            </p>
          </div>
          {reviewAnalytics.sampleComments.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">No written comments present in current filter scope.</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {reviewAnalytics.sampleComments.map((c) => (
                <div key={c.reviewId} className="px-5 py-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      {c.score} / 5 {c.title ? `· ${c.title}` : ''}
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      {c.deliveryStatus} · {c.creationDate.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{c.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
