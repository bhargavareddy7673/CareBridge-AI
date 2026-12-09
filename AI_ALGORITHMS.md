# AI Algorithms & Mathematical Formulations — CareBridge AI

## 1. Smart Resume Intelligence (PyMuPDF + NLP)
- **Extraction:** `fitz` (PyMuPDF) extracts raw text per page, gracefully rejecting encrypted, corrupted, empty, or non-PDF files with structured error codes.
- **Structured Parsing:** Combines spaCy (`en_core_web_sm`) entity/noun-chunk recognition with curated healthcare ontology lexicons (clinical skills, specializations, nursing degrees `BSN`/`GNM`/`MSc Nursing`, regulatory bodies `NMC`/`DHA`/`DoH`/`MOHAP`/`INC`/`NMC-NG`, language certifications `IELTS`/`OET`/`Goethe B2`/`telc Pflege`, and experience duration extraction).
- **Provenance & Safety:** Every extracted field carries `confidence` and `verification_status="unverified_extracted"`. Users must review and confirm before persisting to their verified profile.

## 2. Hybrid AI Job Matching & TF-IDF Baseline
- **Semantic Representation:** Candidate profile text (role, specializations, skills, qualifications, experience summary) and job description text are encoded using `sentence-transformers/all-MiniLM-L6-v2` (384-dim L2-normalized dense embeddings).
- **Semantic Similarity Score:**
  $$S_{\text{sem}}(c, j) = \max\left(0, \frac{\mathbf{e}_c \cdot \mathbf{e}_j}{\|\mathbf{e}_c\|_2 \|\mathbf{e}_j\|_2}\right) \in [0, 1]$$
  Decomposed into skill overlap, role alignment, and experience alignment sub-signals for explainability.
- **TF-IDF Baseline:** `TfidfVectorizer(ngram_range=(1, 2), stop_words="english")` cosine similarity over the exact same corpus for unbiased experimental comparison.
- **Strict Separation from Mandatory Eligibility:**
  Mandatory eligibility $E(c, j) \in \{\text{ELIGIBLE}, \text{PARTIALLY\_ELIGIBLE\_PENDING}, \text{INELIGIBLE}, \text{UNKNOWN}\}$ is computed by deterministic rule evaluation against the target jurisdiction's regulatory requirements (license, language, exam, degree, experience). **A high $S_{\text{sem}}$ never overrides missing mandatory eligibility.**

## 3. Healthcare Eligibility Knowledge Graph (NetworkX)
- Directed graph $G = (V, E)$ where vertices represent `Country`, `Jurisdiction`, `Authority`, `Profession`, `Requirement` (exam, language, registration, document, experience), and `Milestone`, and edges $(u \to v)$ represent prerequisite dependencies ($u$ must be satisfied before $v$).
- Every requirement node stores `source_url`, `authority`, `jurisdiction`, `profession`, `review_date`, `status` (`verified`, `conditional`, `unknown_awaiting_review`), `estimated_cost_usd`, `official_fee_display`, `estimated_weeks`, and `uncertainty_notes`.
- Supports topological prerequisite discovery, subgraph filtering by target jurisdiction, and cycle detection validation.

## 4. Multi-Objective Career Pathway Optimization
- Given candidate Digital Twin state $s$ (already completed nodes $C \subseteq V$) and target registration milestone $t \in V$:
  1. **Prerequisite Closure:** Compute all ancestor requirements $R(t)$ not yet in $C$.
  2. **Alternative Route Expansion:** Support `OR`-groups (e.g., UK English via IELTS OR OET; Germany deficit via *Anpassungslehrgang* OR *Kenntnisprüfung*).
  3. **Single-Objective Optimization (Dijkstra):** Minimize $\sum w_c(v)$ (lowest estimated cost) or $\sum w_t(v)$ (shortest estimated weeks) respecting prerequisite ordering and edge transitions.
  4. **Multi-Objective Pareto Optimization:** Enumerate feasible valid route combinations and retain the **Pareto-optimal frontier** over $(\text{total\_cost}, \text{total\_weeks}, \text{known\_certainty\_penalty})$, filtered against candidate `budget` and `available_weeks`.
  5. **Infeasibility & Unknown Handling:** If no route fits within `budget` or `available_weeks`, explicitly return `feasible=False` with exact deficit amounts (`budget_shortfall`, `time_shortfall`). Unknown fees/durations remain `None` (displayed as "Unknown / varies by state") rather than fabricated zeros.

## 5. Career Digital Twin Simulation Engine
- State vector: $\text{Twin} = (\text{baseline\_profile}, \text{mutations}, \text{budget}, \text{time\_horizon\_weeks}, \text{target\_countries})$.
- Applying what-if mutations $\Delta$ yields a **sandboxed virtual state** $s' = \text{apply}(s_0, \Delta)$ without mutating the verified DB profile.
- Re-runs: (a) deterministic eligibility across UK/Germany/UAE authorities, (b) pathway optimizer, and (c) top job match rankings, returning structured before-and-after diffs.

## 6. Evidence-Grounded Career Assistant (RAG)
- Curated chunked knowledge base built strictly from verified official regulatory texts and WHO guidelines.
- Embeds query with `all-MiniLM-L6-v2` and retrieves top-$k$ chunks via cosine similarity above a strict relevance threshold $\tau = 0.35$.
- If no chunk exceeds $\tau$, the assistant explicitly abstains ("Insufficient verified regulatory evidence in knowledge base") instead of guessing. When `ALLOW_EXTERNAL_LLM=false` (default), synthesizes grounded extractive responses with exact source URLs and review dates; never sends private resume data externally.

## 7. Experimental Evaluation Metrics
- **Retrieval / Ranking:** $\text{Precision@K}$, $\text{Recall@K}$, $\text{NDCG@K}$ ($K \in \{5, 10\}$), and per-query latency (ms) comparing TF-IDF vs. `all-MiniLM-L6-v2`.
- **Rule Accuracy:** Exact-match and per-status confusion metrics on independently labeled eligibility test cases.
- **Optimizer Validity:** 100% prerequisite ordering satisfaction, budget constraint adherence, and infeasibility detection rate vs. naive greedy baseline.
- **Assistant Grounding:** Citation precision and out-of-scope abstention accuracy.
