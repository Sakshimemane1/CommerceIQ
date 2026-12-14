# Contributing to CommerceIQ

Thank you for your interest in improving **CommerceIQ**. This repository prioritizes **analytical accuracy**, **grain-safe aggregations**, **zero silent fallbacks**, and **strict security hygiene**.

---

## Development Setup

1. Ensure **Node.js `>= 22.18.0`** is installed.
2. Fork and clone the repository, then create a feature branch:
   ```bash
   git checkout -b feat/your-change
   ```
3. Install dependencies and configure local environment variables (optional `GEMINI_API_KEY`):
   ```bash
   npm install
   cp .env.example .env
   ```
4. Start the local development server:
   ```bash
   npm run dev
   ```

---

## Quality & Security Standards

Before opening a pull request, verify every requirement below:

1. **Centralized Engine Discipline**:
   - All KPI, segmentation, cohort, and data-quality metrics must originate in `src/engine/analyticsEngine.ts`. Do not duplicate metric calculations inside React views.
   - Preserve independent grain aggregation (`orders`, `order_items`, `order_payments`, `order_reviews`, `customers` via `customer_unique_id`) so 1-to-N joins never multiply totals.
2. **Governance Synchronization**:
   - Any new or modified KPI must update `src/engine/kpiDefinitions.ts` and `KPI_DICTIONARY.md`.
3. **Security Hygiene**:
   - Never expose secrets via `VITE_*` client environment variables or commit `.env` files, API keys, or raw Kaggle/Olist `.csv` files.
   - Validate all API inputs, payload sizes, headers, and error responses cleanly without leaking stack traces.
4. **Verification Gate**:
   Run all checks and ensure zero errors before pushing:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
   If you add new analytical rules, CSV validations, or API endpoints, add corresponding deterministic assertions to `src/engine/validationTests.ts` or `tests/runAllTests.ts`.
