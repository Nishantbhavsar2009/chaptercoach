# SPEC — ChapterCoach

**Hackathon:** Teens in AI Global Challenge 2027 · track: AI for Education & Access to Learning
**Slug:** teens-in-ai · **Build window:** 7–10 Dec 2026 (finish well before 10 Dec 23:59 IST)

## Problem
Students revise by re-reading, which feels productive but is not. Good practice questions and spaced
repetition exist (Anki, quiz apps) but making cards from *your own* textbook chapter is slow, hosted AI
tools need accounts/keys (many forbid under-18s), and AI-written questions can be wrong with no way to check.

## Target user
A school student (e.g. an Indian Class 9-12 science student, but any syllabus) with a textbook chapter and a
phone/laptop, possibly on a poor connection, who wants "what should I revise today?" without an account.

## The one wow moment (<30 s)
Click a bundled sample chapter (or snap a photo of a page -> OCR) -> ~10 graded questions appear in seconds, and
every question shows its **source sentence highlighted in the chapter**, with a live "10/10 grounded" badge.
Answer, get marked, and see the SM-2 schedule + a retention forecast update.

## Features -> why it matters (no published criteria; organisers stress "actionable, measurable, practical")
| Feature | Maps to |
|---|---|
| Paste text / photo OCR (tesseract.js) -> questions | Practical, access (any chapter, any syllabus) |
| MCQ + fill-in + explain questions, difficulty-graded | Actionable |
| Source sentence highlighted for every question; ungrounded questions dropped | Trust, AI safety; Measurable |
| SM-2 spaced repetition, "due today" queue | Actionable |
| Retention forecast calibrated to the student's own history (1-parameter fit) | Measurable |
| Groundedness eval on bundled chapters incl. adversarial negative controls (published in README) | Measurable, honest |
| Runs fully in the browser; progress only in localStorage; no accounts, no keys | Access, privacy, under-18 friendly |

## AI (core, keyless, in-browser) — updated after Codex review (55/100)
**Primary AI interaction:** source-backed semantic answer assessment: NLI (Xenova/nli-deberta-v3-xsmall) + MiniLM against the source sentence, conservative combination, "needs checking" when unsure; validated on a frozen held-out benchmark (benchmark/heldout.json). Official judging weights: AI Use & Ethics 25, Social Impact 25, Coding 20, UX & Accessibility 15, Creativity 15.

1. **Engine A — WebLLM (WebGPU)**: Llama-3.2-1B-Instruct (q4f16) generates questions as JSON from numbered sentences. Opt-in download (~0.7-0.9 GB, cached).
2. **Engine B — deterministic + neural embeddings (always works)**: sentence selection, key-term extraction, cloze/MCQ construction; distractors and
   grounding/marking use `all-MiniLM-L6-v2` embeddings via transformers.js (WASM, ~23 MB). Lexical fallback if the model cannot load.
3. **Grounding verifier** (shared): every question from either engine must map to a source span whose text contains/entails the answer; otherwise dropped & counted.
4. **OCR**: tesseract.js (WASM) for photos.
UI always states which engine produced the questions.

## Non-goals
Accounts, cloud sync, teacher dashboards, PDFs/multi-chapter books, non-English OCR, proving learning gains (we forecast, we don't claim outcomes), hosted LLM APIs.

## Stack
Vite + vanilla JS (no framework), static deploy on Vercel. Tests: node:test. E2E: Playwright (fallback path; headless Chromium has no WebGPU).

## Time budget
Day 1: core lib + tests + eval. Day 2: UI, OCR, WebLLM wiring. Day 3: deploy, e2e, review, docs. Done before 10 Dec.
