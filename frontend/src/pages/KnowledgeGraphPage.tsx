import React, { useEffect, useState } from 'react';
import { ExternalLink, Info } from 'lucide-react';
import { apiRequest } from '@/api/client';
import { Alert, Badge, Card, HelpTip, LoadingState, PageIntro } from '@/components/ui';
import { formatJurisdictionLabel, HEALTHCARE_GLOSSARY } from '@/lib/carebridgeLabels';
import { formatCurrency } from '@/lib/utils';

interface GraphNode {
  code: string;
  title: string;
  description: string;
  category: string;
  profession: string;
  country_code: string;
  country_name: string;
  jurisdiction_code: string;
  authority_code: string;
  authority_name: string;
  official_fee_display: string;
  estimated_cost_usd: number | null;
  estimated_weeks: number | null;
  status: string;
  source_url: string;
  review_date: string;
  uncertainty_notes: string;
  x: number;
  y: number;
}

interface GraphEdge {
  source: string;
  target: string;
  relation: string;
  or_group: string | null;
}

interface GraphResponse {
  node_count: number;
  edge_count: number;
  is_dag: boolean;
  verified_count: number;
  conditional_count: number;
  unknown_count: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function KnowledgeGraphPage() {
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>('UK');
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const qs = countryFilter ? `?country_code=${countryFilter}` : '';
    apiRequest<GraphResponse>(`/innovation/knowledge-graph${qs}`)
      .then((g) => {
        setGraph(g);
        setSelected(g.nodes[0] || null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load country licensing requirements.'))
      .finally(() => setLoading(false));
  }, [countryFilter]);

  const maxX = graph ? Math.max(960, ...graph.nodes.map((n) => n.x + 210)) : 960;
  const maxY = graph ? Math.max(460, ...graph.nodes.map((n) => n.y + 110)) : 460;
  const nodeMap = new Map((graph?.nodes || []).map((n) => [n.code, n]));

  const formatNodeStatus = (status: string) => {
    if (status === 'verified') return { label: 'Verified Official Rule', tone: 'emerald' as const };
    if (status === 'conditional') return { label: 'Varies by State / Case', tone: 'amber' as const };
    return { label: 'Fee Pending Confirmation', tone: 'rose' as const };
  };

  return (
    <div className="space-y-6">
      <PageIntro
        title="Country Licensing Requirements"
        description="See every licensing milestone in order, along with official fees, timelines, and government authority links for Registered Nurses."
        nextStep="Choose a country from the dropdown and click any requirement box to inspect its official portal and rules."
        actions={
          <select
            aria-label="Filter country requirements"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="UK">United Kingdom (NMC)</option>
            <option value="DE">Germany (State Recognition)</option>
            <option value="AE">United Arab Emirates (Dubai, Abu Dhabi, MOHAP, Sharjah)</option>
            <option value="">All Covered Countries</option>
          </select>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}

      {loading || !graph ? (
        <LoadingState label="Loading country licensing requirements..." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone="navy">Total Milestones: {graph.node_count}</Badge>
            <Badge tone="emerald">Verified Official Rules: {graph.verified_count}</Badge>
            <Badge tone="amber">State-Dependent Rules: {graph.conditional_count}</Badge>
            <Badge tone="rose">Fees Pending Confirmation: {graph.unknown_count}</Badge>
            <HelpTip label={HEALTHCARE_GLOSSARY.anerkennung.term} text={HEALTHCARE_GLOSSARY.anerkennung.explanation} />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Interactive Visual Step Map */}
            <Card className="lg:col-span-8 p-3 overflow-x-auto">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-500">
                <span>Click any step box to inspect its fee, timeline, and official website.</span>
                <span>Solid arrow = Required step • Dashed arrow = Alternative option</span>
              </div>
              <svg
                viewBox={`0 0 ${maxX} ${maxY}`}
                className="w-full h-auto min-w-[540px] rounded-lg border border-slate-200 bg-slate-50"
                role="img"
                aria-label="Visual map of country licensing requirements"
              >
                <defs>
                  <marker id="arrow-solid" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
                  </marker>
                  <marker id="arrow-dash" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                  </marker>
                </defs>

                {graph.edges.map((edge, idx) => {
                  const s = nodeMap.get(edge.source);
                  const t = nodeMap.get(edge.target);
                  if (!s || !t) return null;
                  const isAlt = edge.relation === 'alternative_prerequisite';
                  return (
                    <line
                      key={`${edge.source}-${edge.target}-${idx}`}
                      x1={s.x + 175}
                      y1={s.y + 38}
                      x2={t.x}
                      y2={t.y + 38}
                      stroke={isAlt ? '#0d9488' : '#64748b'}
                      strokeWidth={2}
                      strokeDasharray={isAlt ? '6 4' : undefined}
                      markerEnd={isAlt ? 'url(#arrow-dash)' : 'url(#arrow-solid)'}
                    />
                  );
                })}

                {graph.nodes.map((n) => {
                  const isSel = selected?.code === n.code;
                  const strokeColor =
                    n.status === 'verified'
                      ? '#0d9488'
                      : n.status === 'conditional'
                      ? '#d97706'
                      : '#e11d48';
                  const fillColor = isSel ? '#0a1f3d' : '#ffffff';
                  const textColor = isSel ? '#ffffff' : '#0f172a';
                  const subColor = isSel ? '#99f6e4' : '#475569';
                  const statusLabel =
                    n.status === 'verified' ? 'Official rule' : n.status === 'conditional' ? 'State-dependent' : 'Confirm locally';
                  return (
                    <g
                      key={n.code}
                      transform={`translate(${n.x}, ${n.y})`}
                      onClick={() => setSelected(n)}
                      className="cursor-pointer"
                    >
                      <rect
                        width={175}
                        height={76}
                        rx={10}
                        fill={fillColor}
                        stroke={isSel ? '#0d9488' : strokeColor}
                        strokeWidth={isSel ? 3 : 2}
                      />
                      <text x={10} y={20} fontSize={10} fontWeight="bold" fill={subColor}>
                        {formatJurisdictionLabel(n.jurisdiction_code)}
                      </text>
                      <text x={10} y={38} fontSize={11} fontWeight="600" fill={textColor}>
                        {n.title.slice(0, 24)}
                      </text>
                      <text x={10} y={53} fontSize={11} fontWeight="600" fill={textColor}>
                        {n.title.slice(24, 48)}
                      </text>
                      <text x={10} y={68} fontSize={9.5} fill={subColor}>
                        {statusLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </Card>

            {/* Step Detail Inspector */}
            <Card className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-teal-700" />
                <h2 className="text-lg font-semibold text-[#0a1f3d]">Requirement Details</h2>
              </div>

              {selected ? (
                <div className="space-y-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="navy">{formatJurisdictionLabel(selected.jurisdiction_code)}</Badge>
                    <Badge tone={formatNodeStatus(selected.status).tone}>
                      {formatNodeStatus(selected.status).label}
                    </Badge>
                  </div>
                  <h3 className="text-base font-bold text-[#0a1f3d]">{selected.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-700">{selected.description}</p>

                  <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
                    <p><strong>Authority:</strong> {selected.authority_name}</p>
                    <p><strong>Applies to:</strong> {selected.profession}</p>
                    <p><strong>Official Fee:</strong> {selected.official_fee_display}</p>
                    <p><strong>Est. Prep Cost (USD):</strong> {formatCurrency(selected.estimated_cost_usd)}</p>
                    <p><strong>Est. Timeline:</strong> {selected.estimated_weeks ? `${selected.estimated_weeks} ${selected.estimated_weeks === 1 ? 'week' : 'weeks'}` : 'Unknown / varies by region'}</p>
                    <p><strong>Last Reviewed:</strong> {selected.review_date}</p>
                  </div>

                  {selected.uncertainty_notes && (
                    <Alert tone="warning" title="Helpful Context">
                      {selected.uncertainty_notes}
                    </Alert>
                  )}

                  <a
                    href={selected.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Visit Official Regulatory Portal
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : (
                <p className="text-sm text-slate-600">Select a requirement on the map to read details.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
