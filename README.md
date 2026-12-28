# Library Help Assistant

An AI-powered College Library Help Assistant that classifies student inquiries into **Renewal**, **Fine**, or **Other**, and generates concise, policy-grounded responses using only official library rules—preventing AI hallucinations.

---

## Project Overview

College students frequently ask repetitive questions about book renewals, overdue fines, and library hours. Generic chatbots often invent policies (such as fabricated fine amounts, renewal durations, or opening hours). **Library Help Assistant** solves this by combining:

- **Intent Classification**: Automatically categorizes student messages into `Renewal`, `Fine`, or `Other`.
- **Strict Policy Grounding**: Constrains the AI model to a single source of truth (the official library rules) and keeps every reply under 30 words.
- **Hallucination Prevention & Verification**: Uses Google Gemini Structured Outputs (`responseSchema`), Zod schema validation, and deterministic regex guardrails to detect and block invented fine amounts, renewal periods, or opening hours.
- **Zero-Shot & Few-Shot Prompting**: Lets users switch interactively between `few-shot` (with representative examples) and `zero-shot` (instructions only) prompting modes.

---

## Official Library Rules (Source of Truth)

1. **Book Renewal**: Students may request a book renewal through the library portal.
2. **Fine Information**: Any fine amount must be checked with library staff.
3. **Missing Information**: The supplied rules do **not** state:
   - The renewal period.
   - The fine amount.
   - The library opening hours.
   - Whether the library is open today.
   - Any additional library policies.

When a student asks about unavailable information, the assistant explicitly states that the supplied rules do not specify it and marks the missing topic in `unsupported_details` while keeping `is_supported: true`.

---

## Features

- **Intelligent Message Classification** (`Renewal`, `Fine`, `Other`) based on intent.
- **Concise AI Responses** strictly enforced under 30 words.
- **Support Status & Guardrails**: Displays `Supported` or `Unsupported information detected` badges plus missing-policy callouts.
- **Interactive Prompt Mode Selector**: Toggle between **Few-shot** and **Zero-shot** modes.
- **Clickable Example Prompts**: One-click test questions for all three categories.
- **Production-Ready Backend**: Express + TypeScript, Helmet security headers, CORS allowlist, rate limiting, Zod validation, and clean `AIProvider` abstraction.
- **Responsive Chat UI**: Mobile-first React + Tailwind CSS interface with live backend status indicator, auto-scroll, Enter-to-send, character counter, and clear chat.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express, TypeScript, Zod, Helmet, CORS, `express-rate-limit`
- **AI Integration**: Google GenAI SDK (`@google/genai` with `responseSchema` structured output)
- **Testing**: Vitest, Supertest
- **Deployment**: Render (Backend Web Service), Netlify (Frontend Static Site)

---

## Architecture

```text
+-----------------------+        HTTPS (JSON)        +----------------------------------+
|   React + Vite SPA    |  ----------------------->  |   Express + TypeScript Backend   |
|  (Netlify / Local)    |  <-----------------------  |         (Render / Local)         |
+-----------------------+                            +----------------------------------+
                                                                      |
                                                      1. Zod Request Validation
                                                      2. Prompt Builder (Zero/Few-shot)
                                                      3. Gemini Structured Output
                                                      4. Schema + Hallucination Guardrail
                                                                      |
                                                                      v
                                                     +----------------------------------+
                                                     |        Google Gemini API         |
                                                     +----------------------------------+
```

---

## Folder Structure

```text
Library Assistant/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts              # Validated environment variables
│   │   │   └── libraryRules.ts     # Official rules, labels, limits
│   │   ├── controllers/
│   │   │   └── chatController.ts   # HTTP request/response handlers
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts     # Centralized error & 404 handlers
│   │   │   └── rateLimiter.ts      # API rate limiting
│   │   ├── prompts/
│   │   │   └── systemPrompt.ts     # System prompt + zero-shot/few-shot builder
│   │   ├── routes/
│   │   │   └── chatRoutes.ts       # /api/health and /api/chat routes
│   │   ├── services/
│   │   │   ├── aiProvider.ts       # Provider-agnostic AI interface & errors
│   │   │   ├── chatService.ts      # Core orchestration
│   │   │   └── geminiService.ts    # Google Gemini SDK structured output client
│   │   ├── utils/
│   │   │   └── wordCount.ts        # Word-count enforcement (<30 words)
│   │   ├── validators/
│   │   │   └── chatValidator.ts    # Request & AI response/hallucination guards
│   │   ├── app.ts                  # Express app factory
│   │   └── server.ts               # Server entry point
│   ├── tests/
│   │   └── chat.test.ts            # Unit & API integration tests
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ExamplePrompts.tsx
│   │   │   ├── Header.tsx
│   │   │   ├── MessageBubble.tsx
│   │   │   └── PromptModeSelector.tsx
│   │   ├── services/
│   │   │   └── api.ts              # Backend API client
│   │   ├── types/
│   │   │   └── chat.ts
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── .gitignore
├── netlify.toml
├── render.yaml
└── README.md
```

---

## Local Installation & Running Locally

### Prerequisites
- Node.js `>= 20.0.0`
- A Google AI Studio Gemini API key

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set your `GEMINI_API_KEY`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

Start the backend development server:

```bash
npm run dev
```

### 2. Frontend Setup

Open a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
```

Ensure `frontend/.env` points to your local backend:

```env
VITE_API_BASE_URL=http://localhost:5000
```

Start the frontend development server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Environment Configuration

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API secret key (backend-only) |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model supporting JSON schema structured outputs |
| `PORT` | No | `5000` | HTTP server port (Render injects this automatically) |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `FRONTEND_URL` | Yes (prod) | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `REQUEST_TIMEOUT_MS` | No | `15000` | Gemini request timeout in milliseconds |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limit window in milliseconds |
| `RATE_LIMIT_MAX_REQUESTS` | No | `30` | Max `/api/chat` requests per IP per window |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Yes (prod) | `http://localhost:5000` (dev) | Base URL of the deployed backend API (no trailing slash) |

> **Security Note**: Never place `GEMINI_API_KEY` in `frontend/.env` or Netlify environment variables.

---

## API Documentation

### `GET /api/health`

Checks whether the backend server is running and whether `GEMINI_API_KEY` is configured.

**Response (`200 OK`)**:
```json
{
  "success": true,
  "status": "healthy",
  "service": "library-help-assistant-api",
  "aiConfigured": true,
  "timestamp": "2026-12-28T11:00:00.000Z"
}
```

### `POST /api/chat`

Classifies a student message and returns a policy-grounded response.

**Request Body**:
```json
{
  "message": "Can I renew my book?",
  "mode": "few-shot"
}
```
- `message`: Non-empty string, max 500 characters.
- `mode`: `"few-shot"` (default) or `"zero-shot"`.

**Success Response (`200 OK`)**:
```json
{
  "success": true,
  "data": {
    "label": "Renewal",
    "reply": "Yes. You may request a book renewal through the library portal.",
    "unsupported_details": [],
    "is_supported": true
  }
}
```

**Error Responses**:
- `400 Bad Request`: Empty message, message over 500 characters, invalid `mode`, or malformed JSON.
- `429 Too Many Requests`: Rate limit exceeded.
- `502 Bad Gateway` / `503 Service Unavailable` / `504 Gateway Timeout`: AI service unavailable, unconfigured, or timed out.

---

## Testing Instructions

Run the backend test suite, typecheck, and build:

```bash
cd backend
npm run typecheck
npm test
npm run build
```

Run the frontend typecheck and production build:

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Deployment

### Backend Deployment on Render

This repository includes [`render.yaml`](render.yaml) configured for a Render Web Service:
- **Root Directory**: `backend`
- **Build Command**: `npm ci && npm run build`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

In the Render Dashboard, set these environment variables:
- `NODE_ENV` = `production`
- `GEMINI_API_KEY` = `your-gemini-api-key`
- `GEMINI_MODEL` = `gemini-2.5-flash`
- `FRONTEND_URL` = `https://your-site.netlify.app` (set after deploying Netlify, then redeploy/update)

### Frontend Deployment on Netlify

This repository includes [`netlify.toml`](netlify.toml) with SPA redirect rules:
- **Base Directory**: `frontend`
- **Build Command**: `npm ci && npm run build`
- **Publish Directory**: `dist`

In the Netlify Dashboard (**Site configuration -> Environment variables**), set:
- `VITE_API_BASE_URL` = `https://your-render-service.onrender.com`

---

## Screenshots

_Add screenshots of the desktop and mobile chat interface here after deploying or running locally with a Gemini API key._

---

## Known Limitations

- **Single-Turn Context**: Each request is evaluated independently against the official library rules without multi-turn conversation memory.
- **Static Ruleset**: Library policies are defined in `backend/src/config/libraryRules.ts`; updating policies requires editing that file and redeploying.
- **External AI Dependency**: Live AI classification requires a valid `GEMINI_API_KEY` with available quota.
