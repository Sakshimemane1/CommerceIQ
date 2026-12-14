import { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { buildAiContextSummary } from '../engine/analyticsEngine';
import type { ComputedAnalytics, GlobalFilters } from '../engine/types';

interface AiAnalystDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  analytics: ComputedAnalytics;
  filters: GlobalFilters;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTED_QUESTIONS = [
  'What changed in sales this month?',
  'Which categories have the highest item sales?',
  'Which customer segments have the most repeat purchases?',
  'Which regions experience delivery delays?',
  'What business risks are visible in the selected data?',
];

export function AiAnalystDrawer({
  isOpen,
  onClose,
  analytics,
  filters,
}: AiAnalystDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeFilterCount = [
    filters.dateStart,
    filters.dateEnd,
    filters.state,
    filters.category,
    filters.sellerId,
    filters.orderStatus,
    filters.paymentType,
    filters.searchQuery,
  ].filter(Boolean).length;

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim().slice(0, 1000);
    if (!trimmed || loading) return;

    setError(null);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const context = buildAiContextSummary(analytics, filters);
      const res = await fetch('/api/analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          context,
          history: nextMessages.slice(0, -1).slice(-10),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `AI Analyst request failed (HTTP ${res.status}).`);
      }
      setMessages([...nextMessages, { role: 'assistant', content: data.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Analyst.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col no-print">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#1e3a5f]" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">AI Business Analyst</h2>
            <p className="text-[11px] text-slate-500">
              Grounded strictly in computed metrics · No fabricated figures
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI Analyst"
          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active Scope Indicator */}
      <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 flex items-center justify-between gap-2 font-mono tabular-nums">
        <span>
          Source: {analytics.datasetSource === 'demo' ? 'Synthetic Demo' : 'Uploaded CSV'}
        </span>
        <span>
          {activeFilterCount > 0 ? `${activeFilterCount} filter(s) active` : 'Unfiltered'} · {analytics.kpis.eligibleOrders.toLocaleString()} orders
        </span>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              Ask questions about the currently filtered{' '}
              <strong className="text-slate-900">
                {analytics.datasetSource === 'demo' ? 'Synthetic Demo' : 'Uploaded'}
              </strong>{' '}
              dataset. Responses cite only computed totals, trends, RFM segments, and SLA metrics, and never fabricate COGS or profit figures.
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Suggested Questions</span>
              </div>
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-[#1e3a5f] hover:text-slate-900 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-lg p-3.5 text-xs leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-[#1e3a5f] text-white ml-8'
                : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
            }`}
          >
            {m.content}
          </div>
        ))}

        {loading && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500 mr-4">
            Analyzing computed dataset context...
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="p-4 border-t border-slate-200 bg-white space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={1000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about sales, RFM, delivery delays..."
            className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#1e3a5f]"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            aria-label="Send question"
            className="p-2 bg-[#1e3a5f] text-white rounded-lg hover:bg-[#152a45] disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        {input.length > 800 && (
          <div className="text-[11px] text-slate-400 font-mono text-right">
            {input.length} / 1000
          </div>
        )}
      </form>
    </div>
  );
}
