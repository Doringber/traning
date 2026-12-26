from __future__ import annotations

PRESETS: list[dict] = [
    {
        "id": "senior-automation-ai-qe",
        "mode": "interview",
        "title": "Senior Automation / AI Quality Engineer",
        "summary": "Behavioral + technical loop covering test architecture, LLM evals, and CI quality gates.",
        "cv_text": """Alex Rivera
Senior Automation Engineer — 7 years
Experience
- Led Playwright + Pytest automation for a B2B SaaS platform; cut regression time from 9h to 42m.
- Built an LLM evaluation harness scoring hallucination, groundedness, and tool-call accuracy.
- Owned CI quality gates in GitHub Actions; blocked 31 high-severity releases in 2025.
- Mentored 4 engineers on contract testing and flake triage.
Skills: Python, TypeScript, Playwright, Pytest, FastAPI, SQL, Docker, GitHub Actions, prompt evaluation, observability.
Education: B.S. Computer Science.""",
        "job_description": """Senior Automation / AI Quality Engineer
We need someone who can design reliable test architecture for AI-assisted products.
Responsibilities:
- Build end-to-end and API automation with measurable flake budgets.
- Design evaluation sets for LLM features: faithfulness, safety, latency, and regression.
- Partner with product to define quality bars and release criteria.
- Coach engineers on debugging distributed failures.
Requirements:
- 5+ years in test automation or quality engineering.
- Strong Python and CI/CD.
- Experience evaluating generative AI systems is a plus.
- Clear written and verbal communication; able to challenge vague requirements.""",
    },
    {
        "id": "frontend-engineer",
        "mode": "interview",
        "title": "Frontend Engineer (React)",
        "summary": "Product-minded frontend interview: architecture, performance, and collaboration.",
        "cv_text": """Jordan Lee
Frontend Engineer — 5 years
- Shipped a design system used by 6 product squads.
- Improved LCP from 3.8s to 1.9s on the checkout funnel.
- Led migration from CRA to Vite + TypeScript.
Skills: React, TypeScript, accessibility, performance, GraphQL.""",
        "job_description": """Frontend Engineer
Build polished, accessible React interfaces. Care about performance, design systems, and pairing with design. 4+ years shipping production UI.""",
    },
    {
        "id": "star-behavioral",
        "mode": "interview",
        "title": "Behavioral STAR intensive",
        "summary": "Practice conflict, ownership, failure, and influence stories with tight follow-ups.",
        "cv_text": "Mid-level engineer preparing for behavioral rounds. Wants sharper STAR stories.",
        "job_description": "Any senior IC role. Interviewers will probe Situation, Task, Action, Result, and what you would do differently.",
    },
    {
        "id": "transformers-study",
        "mode": "study",
        "title": "Transformers & attention",
        "topic": "Transformer architecture and attention",
        "summary": "Socratic review of self-attention, positional encoding, and training dynamics.",
        "study_text": """Transformers replace recurrence with self-attention. Each token emits query, key, and value vectors.
Attention(Q,K,V) = softmax(QK^T / sqrt(d_k)) V. Multi-head attention lets the model attend to different subspaces.
Positional encodings inject order because attention itself is permutation-invariant. Encoder blocks use self-attention;
decoder blocks add causal masking and cross-attention. Residual connections and layer norm stabilize deep stacks.
Training uses teacher forcing and cross-entropy over next-token prediction. Scaling laws relate loss to compute, data, and parameters.""",
    },
    {
        "id": "system-design-study",
        "mode": "study",
        "title": "System design fundamentals",
        "topic": "Caching, queues, and consistency",
        "summary": "Active recall on latency, caches, backpressure, and consistency models.",
        "study_text": """Latency vs throughput: optimize the slowest hop first. Caches trade freshness for speed; pick TTLs and invalidation deliberately.
Write-through vs write-back changes durability. Queues absorb bursts and create backpressure. At-least-once delivery needs idempotent consumers.
CAP: under partition you choose consistency or availability. Eventual consistency needs conflict handling. Measure p95/p99, not just averages.""",
    },
]
