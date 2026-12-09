import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Card, LoadingState } from '@/components/ui';

interface EvalReport {
  available: boolean;
  generated_at?: string;
  dataset_seed?: number;
  matching_comparison?: {
    queries_evaluated: number;
    open_vacancies_corpus: number;
    sentence_transformer: Record<string, number | string>;
    tfidf_baseline: Record<string, number | string>;
    paraphrase_stress_split?: {
      queries_evaluated: number;
      sentence_transformer_precision_at_5: number;
      tfidf_baseline_precision_at_5: number;
      interpretation: string;
    };
    ranking_examples: Array<{
      case_id: string;
      target_specialty: string;
      semantic_top_3: Array<{ title: string; score: number; relevant: boolean }>;
      tfidf_top_3: Array<{ title: string; score: number; relevant: boolean }>;
    }>;
  };
  eligibility_evaluation?: { total_cases: number; correct: number; accuracy: number };
  pathway_optimization?: {
    total_cases: number;
    prerequisite_satisfaction_rate: number;
    feasibility_detection_accuracy: number;
    naive_baseline_infeasibility_misses: number;
  };
  career_assistant_grounding?: { total_queries: number; passed: number; accuracy: number };
}

export function AiEvaluationPage() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<EvalReport>('/admin/evaluation-report')
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load AI evaluation metrics.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading reproducible AI evaluation benchmarks..." />;
  if (error || !report) return <Alert tone="danger">{error || 'Evaluation report unavailable.'}</Alert>;
  if (!report.available || !report.matching_comparison) {
    return <Alert tone="warning">Evaluation report has not been generated yet. Run backend/scripts/run_evaluation.py.</Alert>;
  }

  const mc = report.matching_comparison;
  const st = mc.sentence_transformer;
  const tf = mc.tfidf_baseline;

  const chartData = [
    { metric: 'Precision@5', SentenceTransformer: Number(st.precision_at_5), TFIDF: Number(tf.precision_at_5) },
    { metric: 'Precision@10', SentenceTransformer: Number(st.precision_at_10), TFIDF: Number(tf.precision_at_10) },
    { metric: 'Recall@10', SentenceTransformer: Number(st.recall_at_10), TFIDF: Number(tf.recall_at_10) },
    { metric: 'NDCG@5', SentenceTransformer: Number(st.ndcg_at_5), TFIDF: Number(tf.ndcg_at_5) },
    { metric: 'NDCG@10', SentenceTransformer: Number(st.ndcg_at_10), TFIDF: Number(tf.ndcg_at_10) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="h-6 w-6 text-teal-700" />
          <h1 className="text-2xl font-bold text-[#0a1f3d]">Technical Evaluation Dashboard</h1>
          <Badge tone="navy">Seed: {report.dataset_seed}</Badge>
          <Badge tone="slate">Generated: {report.generated_at}</Badge>
        </div>
        <p className="text-sm text-slate-600">
          Dedicated engineering benchmark dashboard comparing <code>all-MiniLM-L6-v2</code> semantic embeddings vs.{' '}
          <code>TF-IDF</code> cosine similarity baseline, deterministic eligibility rules, pathway optimization, and RAG grounding.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Eligibility Rule Accuracy</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {Math.round((report.eligibility_evaluation?.accuracy || 0) * 100)}%
          </p>
          <p className="text-xs text-slate-600">
            {report.eligibility_evaluation?.correct} / {report.eligibility_evaluation?.total_cases} test cases
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Pathway Feasibility Detection</p>
          <p className="mt-1 text-2xl font-bold text-teal-700">
            {Math.round((report.pathway_optimization?.feasibility_detection_accuracy || 0) * 100)}%
          </p>
          <p className="text-xs text-slate-600">
            Naive baseline missed {report.pathway_optimization?.naive_baseline_infeasibility_misses} infeasible paths
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">RAG Citation &amp; Abstention</p>
          <p className="mt-1 text-2xl font-bold text-[#0a1f3d]">
            {Math.round((report.career_assistant_grounding?.accuracy || 0) * 100)}%
          </p>
          <p className="text-xs text-slate-600">
            {report.career_assistant_grounding?.passed} / {report.career_assistant_grounding?.total_queries} queries
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase text-slate-500">Query Latency (Mean)</p>
          <p className="mt-1 text-lg font-bold text-[#0a1f3d]">
            ST: {st.mean_query_latency_ms} ms | TF-IDF: {tf.mean_query_latency_ms} ms
          </p>
          <p className="text-xs text-slate-600">{mc.open_vacancies_corpus} open vacancies indexed</p>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-[#0a1f3d]">
          Structured Query Split: Sentence Transformer vs. TF-IDF Baseline ({mc.queries_evaluated} queries)
        </h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="SentenceTransformer" name="all-MiniLM-L6-v2" fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="TFIDF" name="TF-IDF Baseline" fill="#0a1f3d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {mc.paraphrase_stress_split && (
          <Alert tone="info" title="Transparent Baseline Comparison & Paraphrase Stress Split">
            <p>
              <strong>Paraphrase / Vocabulary-Mismatch Precision@5:</strong> all-MiniLM-L6-v2 ={' '}
              <strong>{mc.paraphrase_stress_split.sentence_transformer_precision_at_5}</strong> vs. TF-IDF Baseline ={' '}
              <strong>{mc.paraphrase_stress_split.tfidf_baseline_precision_at_5}</strong>.
            </p>
            <p className="mt-1">{mc.paraphrase_stress_split.interpretation}</p>
          </Alert>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-[#0a1f3d]">Sample Qualitative Ranking Comparison</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {mc.ranking_examples.map((ex) => (
            <div key={ex.case_id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-2">
              <p className="font-bold text-[#0a1f3d]">{ex.case_id}: {ex.target_specialty}</p>
              <div>
                <p className="font-semibold text-teal-800">all-MiniLM-L6-v2 Top 3:</p>
                <ul className="list-disc pl-4 text-slate-700">
                  {ex.semantic_top_3.map((r, i) => (
                    <li key={i}>{r.title.slice(0, 38)}... ({r.score})</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-800">TF-IDF Baseline Top 3:</p>
                <ul className="list-disc pl-4 text-slate-600">
                  {ex.tfidf_top_3.map((r, i) => (
                    <li key={i}>{r.title.slice(0, 38)}... ({r.score})</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
