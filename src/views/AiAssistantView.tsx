import { useState, type FormEvent } from 'react';
import { Bot, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import { parseJsonResponse } from '../utils/api.ts';
import type { AiDecisionAnalysis } from '../types.ts';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const PRESET_SCENARIOS = [
  {
    label: 'Analyze Critical Stockouts & Redistribution',
    prompt:
      'Identify the most urgent medicine stockout risks across our 5 facilities (including Meropenem 1g IV and Norepinephrine) and recommend safe hospital-to-hospital redistribution actions.',
  },
  {
    label: 'Mitigate 30-Day Expiry Wastage',
    prompt:
      'Review batches expiring within 30 to 60 days and recommend safe FEFO utilization or vendor actions without transferring expired stock.',
  },
  {
    label: 'Executive Procurement & Cold-Chain Briefing',
    prompt:
      'Summarize immediate supplier procurement priorities and cold-chain constraints across all regional clinics and tertiary hospitals.',
  },
];

export function AiAssistantView({ token }: { token: string }) {
  const [analysis, setAnalysis] = useState<AiDecisionAnalysis | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const runAnalysis = async (promptText: string) => {
    setLoadingAnalysis(true);
    setAnalysisError(null);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ prompt: promptText }),
      });
      const data = await parseJsonResponse<{ analysis: AiDecisionAnalysis }>(
        res,
        'AI analysis failed.'
      );
      setAnalysis(data.analysis);
    } catch (err: unknown) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to run AI briefing.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setChatError(null);
    setChatHistory((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setSendingChat(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = await parseJsonResponse<{ answer: string }>(res, 'AI response failed.');
      setChatHistory((prev) => [...prev, { role: 'assistant', text: data.answer }]);
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : 'Failed to reach AI service.');
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Briefing Triggers */}
      <div className="neon-panel-static rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F2FFF8]">
              AI Supply Decision Assistant
            </h3>
            <p className="text-xs text-[#91ADA0]">
              Grounded directly in live facility inventory, regression forecasts, expiry windows, and
              cold-chain constraints. Recommendations require authorized human verification.
            </p>
          </div>
          <Sparkles className="w-5 h-5 text-[#FFD700] shrink-0" />
        </div>

        <div className="flex flex-wrap gap-3">
          {PRESET_SCENARIOS.map((sc) => (
            <button
              key={sc.label}
              type="button"
              disabled={loadingAnalysis}
              onClick={() => runAnalysis(sc.prompt)}
              className="neon-btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {analysisError && (
        <div className="p-4 rounded-xl bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
          {analysisError}
        </div>
      )}

      {loadingAnalysis && (
        <div className="neon-panel-static rounded-xl p-8 text-center">
          <div className="w-10 h-10 mx-auto mb-3 rounded-full border-2 border-[#00FF9C]/30 border-t-[#00FF9C] animate-spin" />
          <p className="text-sm text-[#00FF9C] font-semibold">
            Synthesizing live supply network telemetry...
          </p>
        </div>
      )}

      {/* Structured AI Decision Output */}
      {analysis && !loadingAnalysis && (
        <div className="neon-panel rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#00D9A6]/15">
            <div>
              <h4 className="font-display text-lg font-bold text-[#00FF9C] neon-glow-text-emerald">
                {analysis.headline}
              </h4>
              <p className="text-xs text-[#91ADA0] mt-1">
                Affected Facilities: {analysis.affected_facilities.join(' · ')}
              </p>
            </div>
            <StatusBadge status={analysis.priority_level} />
          </div>

          <p className="text-sm text-[#F2FFF8] leading-relaxed">{analysis.summary}</p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-[#050D0B]/70 border border-[#FF4D6D]/25 space-y-2.5">
              <h5 className="font-display font-bold text-xs text-[#FF4D6D] uppercase tracking-wider">
                Risk Explanations
              </h5>
              <ul className="space-y-2 text-xs text-[#F2FFF8]/90 list-disc pl-4">
                {analysis.risk_explanations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-[#050D0B]/70 border border-[#00FF9C]/25 space-y-2.5">
              <h5 className="font-display font-bold text-xs text-[#00FF9C] uppercase tracking-wider">
                Expected Operational Benefits
              </h5>
              <p className="text-xs text-[#F2FFF8]/90 leading-relaxed">{analysis.expected_benefits}</p>
              <div className="pt-2 border-t border-[#00D9A6]/15 flex items-start gap-2 text-[11px] text-[#FFD700]">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{analysis.verification_note}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h5 className="font-display font-bold text-xs text-[#00D9A6] uppercase tracking-wider">
              Recommended Actions
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.recommended_actions.map((act, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#050D0B]/60 border border-[#00D9A6]/20 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#00FF9C]">{act.action}</span>
                    <span className="text-xs font-mono-tabular text-[#FFD700]">{act.quantity}</span>
                  </div>
                  <div className="text-xs text-[#F2FFF8]">{act.target_facility}</div>
                  <p className="text-[11px] text-[#91ADA0]">{act.rationale}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Supply Intelligence Q&A */}
      <div className="neon-panel-static rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#00FF9C]" />
          <h4 className="font-display font-bold text-sm text-[#F2FFF8]">
            Ask Supply Network Question
          </h4>
        </div>

        {chatHistory.length > 0 && (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {chatHistory.map((turn, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                  turn.role === 'user'
                    ? 'bg-[#00FF9C]/12 border border-[#00FF9C]/30 text-[#F2FFF8] ml-8'
                    : 'bg-[#050D0B]/80 border border-[#00D9A6]/20 text-[#F2FFF8] mr-8'
                }`}
              >
                <div className="text-[10px] font-semibold text-[#91ADA0] mb-1">
                  {turn.role === 'user' ? 'Supply Operator' : 'MediStock AI Assistant'}
                </div>
                {turn.text}
              </div>
            ))}
          </div>
        )}

        {chatError && (
          <div className="p-3 rounded-lg bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
            {chatError}
          </div>
        )}

        <form onSubmit={handleChatSubmit} className="flex gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., Which facility can safely donate Insulin Glargine without violating cold chain?"
            className="neon-input flex-1 rounded-lg px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sendingChat || !question.trim()}
            className="neon-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingChat ? 'Analyzing...' : 'Ask AI'}
          </button>
        </form>
      </div>
    </div>
  );
}
