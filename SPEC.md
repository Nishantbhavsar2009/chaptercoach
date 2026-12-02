# SPEC — ChapterCoach

**Hackathon:** Teens in AI Global Challenge 2027 · track: AI for Education & Access to Learning
**Slug:** teens-in-ai · **Build window:** 7–10 Dec 2026 (finish well before 10 Dec 23:59 IST)

## Problem
Students need practice from their own textbook sections. Preparing cards takes effort; a source-linked practice loop can make the task easier to inspect. This prototype tests that workflow without an account or API key. Preparation-time benefits and learning outcomes have not been measured.

## Target user
A school student (e.g. an Indian Class 9-12 science student, but any syllabus) with a textbook chapter and a
phone/laptop, possibly on a poor connection, who wants "what should I revise today?" without an account.

## The demo target (30 seconds after models are ready, not a cold-start promise)
Choose an English factual sample, answer an explanation, compare with its highlighted source and explicitly rate recall to update the SM-2 schedule. First use downloads ~110 MB; cancel/retry and reduced assistance are available. Real phone and fresh-browser timing remains unverified for the follow-up.

## Features -> why it matters (official weights below)
| Feature | Maps to |
|---|---|
| Paste English factual text / photo OCR (tesseract.js) -> questions | Practical, access within supported sections |
| MCQ + fill-in + explain questions, difficulty-graded | Actionable |
| Source sentence highlighted for every question; ungrounded questions dropped | Trust, AI safety; Measurable |
| SM-2 spaced repetition, "due today" queue | Actionable |
| Retention forecast calibrated to the student's own history (1-parameter fit) | Measurable |
| Groundedness eval on bundled chapters incl. adversarial negative controls (published in README) | Measurable, honest |
| Runs fully in the browser; progress only in localStorage; no accounts, no keys | Access, privacy, under-18 friendly |

## AI (core, keyless, in-browser) — updated after Codex review (55/100)
**Primary AI interaction:** source-backed explanation assessment: NLI + MiniLM, with reciprocal support of required source meaning for focused questions and self-check on uncertainty or detected quantity/unit/scientific meaning changes. It remains fallible; see docs/ROUND4_RESULTS.md. Evaluated on frozen source-consistency/challenge sets and separate developer diagnostics (see README); these do not validate completeness grading or learning outcomes. Official judging weights: AI Use & Ethics 25, Social Impact 25, Coding 20, UX & Accessibility 15, Creativity 15.

1. **Engine A — WebLLM (WebGPU)**: Llama-3.2-1B-Instruct (q4f16) generates questions as JSON from numbered sentences. Opt-in download (~0.7-0.9 GB, cached).
2. **Engine B — deterministic + optional neural embeddings**: sentence selection, key-term extraction, cloze/MCQ construction; distractors and
   grounding/marking use `all-MiniLM-L6-v2` embeddings via transformers.js (WASM, ~23 MB). Lexical fallback if the model cannot load.
3. **Span/overlap verifier** (shared): generated questions must map to real source spans containing their answers and meeting overlap/similarity controls. This does not establish semantic consistency. Imported questions have located spans but are labelled unchecked.
4. **OCR**: tesseract.js (WASM) for photos.
UI always states which engine produced the questions.

## Non-goals
Accounts, cloud sync, teacher dashboards, PDFs/multi-chapter books, non-English OCR, proving learning gains (we forecast, we don't claim outcomes), hosted LLM APIs.

## Stack
Vite + vanilla JS (no framework), static deploy on Vercel. Tests: node:test. E2E: Playwright (fallback path; headless Chromium has no WebGPU).

## Time budget
Day 1: core lib + tests + eval. Day 2: UI, OCR, WebLLM wiring. Day 3: deploy, e2e, review, docs. Done before 10 Dec.
