import React, { useState } from 'react';
import { ExternalLink, Send, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Button, Card, PageIntro } from '@/components/ui';

interface Citation {
  title: string;
  authority: string;
  jurisdiction: string;
  source_url: string;
  review_date: string;
  retrieval_similarity: number;
}

interface AssistantTurn {
  question: string;
  grounded: boolean;
  abstained: boolean;
  mode: string;
  answer: string;
  citations: Citation[];
}

const SUGGESTED_QUESTIONS = [
  'What are the NMC UK OSCE and CBT fees and English IELTS requirements?',
  'What German language level is needed for Pflegefachkraft Anerkennung?',
  'How do DHA, DoH, and MOHAP differ for nurses in the UAE?',
  'What is the WHO Health Workforce Support and Safeguards List 2023?',
  'Can you guarantee my Canada NCLEX visa approval and exact salary?',
];

export function CareerAssistantPage() {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<AssistantTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setAsking(true);
    setError(null);
    try {
      const res = await apiRequest<Omit<AssistantTurn, 'question'>>('/trust/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed, top_k: 3 }),
      });
      setHistory((prev) => [{ question: trimmed, ...res }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer right now. Please try again.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageIntro
        title="Career Assistant"
        description="Ask plain-language questions about nursing registration rules, official exam fees, and responsible hiring guidelines."
        nextStep="Type a question below or pick a common topic to receive an answer backed by official authority links."
      />

      <Alert tone="info" title="Official Answers Only — No Guessing">
        Every answer comes from verified nursing authority publications for the UK, Germany, UAE, and WHO. If a question asks
        about an unsupported country or asks for visa/salary guarantees, the assistant will clearly tell you rather than guess.
      </Alert>

      {error && <Alert tone="danger">{error}</Alert>}

      <Card className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            aria-label="Ask a nursing licensing or career question"
            required
            minLength={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about UK NMC fees, German B2 recognition, UAE DHA/DoH/MOHAP, or WHO safeguards..."
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <Button type="submit" variant="secondary" disabled={asking}>
            <Send className="h-4 w-4" />
            {asking ? 'Finding Official Guidance...' : 'Ask Assistant'}
          </Button>
        </form>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-500">Common Questions (try one below):</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                disabled={asking}
                onClick={() => submitQuestion(sq)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-teal-50 hover:border-teal-300 cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {history.map((turn, idx) => (
          <Card key={idx} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <p className="font-semibold text-[#0a1f3d]">Q: {turn.question}</p>
              <Badge tone={turn.abstained ? 'amber' : 'emerald'}>
                {turn.abstained ? 'Outside Verified Coverage' : 'Official Source Answer'}
              </Badge>
            </div>

            <p className="text-sm leading-relaxed text-slate-800">{turn.answer}</p>

            {turn.abstained ? (
              <div className="flex items-center gap-2 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>CareBridge AI declined to answer because reliable official evidence is not available for this topic.</span>
              </div>
            ) : (
              <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Official Sources Used</p>
                <div className="space-y-2">
                  {turn.citations.map((c, cIdx) => (
                    <div key={cIdx} className="flex flex-col justify-between gap-1 text-xs sm:flex-row sm:items-center">
                      <div>
                        <span className="font-semibold text-slate-900">{c.title}</span>{' '}
                        <span className="text-slate-600">
                          ({c.authority} • Reviewed {c.review_date})
                        </span>
                      </div>
                      <a
                        href={c.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline shrink-0"
                      >
                        Official Source <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
