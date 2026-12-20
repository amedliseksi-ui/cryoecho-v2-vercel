"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Phone, Search, Volume2, VolumeX, X } from "lucide-react";
import { KB_ARTICLES, KB_CATEGORY_LABELS, SUGGESTED_QUESTIONS } from "@/lib/knowledgeBase";
import { answerOfflineQuestion } from "@/lib/qaEngine";
import { speakText, stopSpeaking } from "@/lib/speech";
import type { KBArticle, KBCategory } from "@/types/cryoecho";

const CATEGORY_KEYS = Object.keys(KB_CATEGORY_LABELS) as KBCategory[];

export default function KnowledgeQA() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | KBCategory>("all");
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const results = useMemo(() => answerOfflineQuestion(query, category), [query, category]);
  const hasQuery = query.trim().length > 0;

  const toggleSpeak = (art: KBArticle) => {
    if (speakingId === art.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const text = `${art.title}. ${art.summary} Steps: ${art.steps.join(" ")} Avoid: ${art.avoid.join(" ")}`;
    speakText(text, "en", {
      onStart: () => setSpeakingId(art.id),
      onEnd: () => setSpeakingId(null),
    });
  };

  return (
    <div className="space-y-5">
      {/* Search Box */}
      <section className="panel panel-pine space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="panel-title">
              <BookOpen className="h-4 w-4 text-[var(--pine)]" />
              Offline Winter Emergency Q&amp;A
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              Instant local scoring across {KB_ARTICLES.length} curated articles (hypothermia, frostbite, CO,
              stranded vehicles, heating outages, and holiday/cabin safety). Zero network calls.
            </p>
          </div>
          <span className="chip border-[var(--pine)]/40 text-[var(--pine)]">100% Local DB</span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-faint)]" />
          <input
            className="input !pl-9 !pr-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask a question… e.g. 'dizzy near car exhaust' or 'frostbitten fingers'"
            aria-label="Search winter emergency knowledge base"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--muted-faint)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Suggested prompts */}
        <div className="space-y-1.5">
          <p className="eyebrow">Quick questions</p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setCategory("all");
                  setQuery(q);
                }}
                className="rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1 text-left text-xs text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Category filter tabs */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pt-1">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              category === "all"
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            All ({KB_ARTICLES.length})
          </button>
          {CATEGORY_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategory(key)}
              className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                category === key
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {KB_CATEGORY_LABELS[key]}
            </button>
          ))}
        </div>
      </section>

      {/* Results */}
      {results.length === 0 ? (
        <div className="panel text-center">
          <p className="text-sm font-medium text-[var(--ink)]">No strong local match found.</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Try shorter keywords like &ldquo;frostbite&rdquo;, &ldquo;car snow&rdquo;, &ldquo;headache&rdquo;, or &ldquo;fireplace&rdquo;.
            In a life-threatening emergency, call 112 / 911 immediately.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {results.map(({ article, score, matchedTerms }) => {
            const isSpeaking = speakingId === article.id;
            const urgencyStyle =
              article.urgency === "critical"
                ? "border-[var(--flare)]/60 bg-[var(--flare-soft)] text-[var(--flare-ink)]"
                : article.urgency === "high"
                  ? "border-[var(--gold)]/50 bg-[var(--gold-soft)] text-[var(--gold)]"
                  : "border-[var(--pine)]/45 bg-[var(--pine-soft)] text-[var(--pine)]";

            return (
              <article key={article.id} className="panel flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`chip uppercase ${urgencyStyle}`}>{article.urgency}</span>
                      <span className="chip">{KB_CATEGORY_LABELS[article.category]}</span>
                      {hasQuery && score > 0 && (
                        <span className="chip text-[var(--accent)]">score {score}</span>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-semibold leading-snug text-[var(--ink)]">
                      {article.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSpeak(article)}
                    className={`btn shrink-0 !px-2.5 !py-1 !text-[0.72rem] ${isSpeaking ? "btn-on" : ""}`}
                    title="Read aloud"
                  >
                    {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    {isSpeaking ? "Stop" : "Listen"}
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[var(--muted)]">{article.summary}</p>

                {hasQuery && matchedTerms.length > 0 && (
                  <p className="font-mono text-[0.66rem] text-[var(--muted-faint)]">
                    Matched: {matchedTerms.join(", ")}
                  </p>
                )}

                <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pine)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Action steps
                  </p>
                  <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[var(--ink)]">
                    {article.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>

                <div className="space-y-1.5 rounded-lg border border-[var(--flare)]/35 bg-[var(--flare-soft)] p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--flare-ink)]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[var(--flare)]" />
                    Do NOT
                  </p>
                  <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink)]">
                    {article.avoid.map((a) => (
                      <li key={a} className="flex gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--flare)]" />
                        <span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="mt-auto flex items-start gap-1.5 border-t border-[var(--line)] pt-2.5 text-[0.74rem] text-[var(--muted)]">
                  <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--flare)]" />
                  <span>{article.callEmergencyWhen}</span>
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
