from __future__ import annotations

import math
import re
from collections import Counter

from ..config import get_settings

TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+\-#.]{1,}", re.I)


def tokenize(text: str) -> list[str]:
    return [t.lower() for t in TOKEN_RE.findall(text or "")]


def chunk_text(text: str, size: int | None = None, overlap: int | None = None) -> list[str]:
    settings = get_settings()
    size = size or settings.rag_chunk_size
    overlap = overlap or settings.rag_chunk_overlap
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return []
    if len(cleaned) <= size:
        return [cleaned]
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + size)
        if end < len(cleaned):
            split = cleaned.rfind(" ", start + size // 2, end)
            if split > start:
                end = split
        chunks.append(cleaned[start:end].strip())
        if end >= len(cleaned):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def _tfidf_vectors(chunks: list[str]) -> tuple[list[Counter[str]], dict[str, float]]:
    docs = [Counter(tokenize(c)) for c in chunks]
    df: Counter[str] = Counter()
    for doc in docs:
        df.update(doc.keys())
    n = max(len(docs), 1)
    idf = {term: math.log((n + 1) / (freq + 1)) + 1.0 for term, freq in df.items()}
    return docs, idf


def _score(query: Counter[str], doc: Counter[str], idf: dict[str, float]) -> float:
    if not query or not doc:
        return 0.0
    num = 0.0
    qn = 0.0
    dn = 0.0
    for term, qf in query.items():
        wq = qf * idf.get(term, 1.0)
        qn += wq * wq
        if term in doc:
            wd = doc[term] * idf.get(term, 1.0)
            num += wq * wd
    for term, dfreq in doc.items():
        wd = dfreq * idf.get(term, 1.0)
        dn += wd * wd
    if qn == 0 or dn == 0:
        return 0.0
    return num / math.sqrt(qn * dn)


def retrieve(query: str, corpus: str, top_k: int | None = None) -> list[str]:
    settings = get_settings()
    top_k = top_k or settings.rag_top_k
    chunks = chunk_text(corpus)
    if not chunks:
        return []
    if not query.strip():
        return chunks[:top_k]
    docs, idf = _tfidf_vectors(chunks)
    q = Counter(tokenize(query))
    ranked = sorted(
        ((_score(q, doc, idf), chunk) for doc, chunk in zip(docs, chunks)),
        key=lambda x: x[0],
        reverse=True,
    )
    picked = [chunk for score, chunk in ranked if score > 0][:top_k]
    return picked or chunks[: min(2, len(chunks))]


def build_corpus(mode: str, context: dict) -> str:
    if mode == "interview":
        parts = [
            "CANDIDATE CV / RESUME:\n" + (context.get("cv_text") or ""),
            "TARGET JOB DESCRIPTION:\n" + (context.get("job_description") or ""),
            "NOTES:\n" + (context.get("notes") or ""),
        ]
    else:
        parts = [
            "TOPIC:\n" + (context.get("topic") or ""),
            "STUDY MATERIAL:\n" + (context.get("study_text") or ""),
            "NOTES:\n" + (context.get("notes") or ""),
        ]
    return "\n\n".join(p for p in parts if p.split(":\n", 1)[-1].strip())
