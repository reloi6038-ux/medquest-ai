# MedQuest AI — Medical & Surgical Knowledge Challenge

An AI-powered medical education platform where learners take timed, exam-style quizzes across 70+ medical and surgical specialties. Questions are generated on demand by Google Gemini, scored server-side, and passing attempts earn verifiable PDF certificates with QR codes.

**Live demo:** `https://medquest-ai.onrender.com`

---

## What it does

- **AI on-demand exams** — Gemini generates fresh questions per exam. If AI is unavailable, the exam falls back to a curated question bank automatically, so learners always get a working exam.
- **8 exam modes** — Practice, Timed Challenge, Formal Examination, Daily Challenge, Department, Mixed Specialty, Clinical Case, and Survival.
- **Server-authoritative timers** — the backend enforces exam expiry and auto-submits on timeout. Client clocks are never trusted.
- **Detailed explanations** — every question explains why the correct answer is right and each wrong option is wrong.
- **Verified certificates** — passing an exam (70%+) auto-issues a professional PDF certificate with a QR code linking to a public verification page.
- **Gamification** — XP, levels, daily streaks, achievement badges, and global/weekly/monthly/department leaderboards.
- **AI learning assistant** — ask follow-up questions about any medical topic, with medical-safety guardrails (no dosages, no diagnosis).
- **Admin panel** — user management, question approval queue, AI generator, certificate revocation, activity logs, and platform analytics.

## Tech stack

- **Backend:** Node.js 20+, Express.js, Mongoose (MongoDB)
- **Database:** MongoDB Atlas (free tier compatible)
- **AI:** Google Gemini API (`@google/generative-ai`)
- **Auth:** JWT (access + refresh tokens), bcryptjs
- **PDF:** pdfkit + qrcode
- **Email:** nodemailer (console stub in dev, SMTP in production)
- **Frontend:** HTML5, CSS3, vanilla JavaScript (no framework)
- **Deploy:** Render (single Node.js service — API and frontend served together)

## Local development

### Prerequisites

- Node.js 20+ and npm 10+
- MongoDB Atlas account (free M0 cluster)
- Gemini API key from [aistudio.google.com](https://aistudio.google.com/app/apikey)

### Setup

```bash
git clone <your-repo-url>
cd medquest-ai
npm install
cp .env.example .env   # edit with your credentials
npm run seed:departments
npm run seed:achievements
npm run seed:questions
npm run dev
```
