# Zuvi — Phase 6.8.4.3 Source Configuration & Watch Pattern Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Date:** 2026-12-27  
**Mode:** Focused audit & correction only (no Railway account created/linked, no `config apply`, no deployment, no Neon changes, no secret exposure, no Git commits/pushes).

---

## 1. Source Configuration Audit

Verified against the local Git repository and the official `railway@3.26.0` (`railway/iac`) `github()` and `ServiceSource` declarations:

- **Git remote verified:** `origin https://github.com/kit29-25bad095/Zuvi.git`
- **Local & remote default branch verified:** `main` (`remotes/origin/HEAD -> origin/main`)
- **SDK signature verified (`railway@3.26.0` `dist/iac/index.js` & `dist/index-C_SpEd2w.d.ts`):**
  ```ts
  github(repo: string, options?: Omit<SourceConfig, "type" | "repo" | "image" | "autoUpdates">): SourceConfig
  // Produces: { type: "github", repo: "kit29-25bad095/Zuvi", branch: "main", rootDirectory: "/" }
  ```
- **All three services configured identically and accurately in [`.railway/railway.ts`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/.railway/railway.ts):**
  - `commerce-api`: `github("kit29-25bad095/Zuvi", { branch: "main", rootDirectory: "/" })`
  - `mcp-server`: `github("kit29-25bad095/Zuvi", { branch: "main", rootDirectory: "/" })`
  - `genie-web`: `github("kit29-25bad095/Zuvi", { branch: "main", rootDirectory: "/" })`
- **No invented properties** are used.
- **Manual Railway prerequisite (cannot be encoded in IaC):** Ensure Railway's GitHub App is installed and granted access to `kit29-25bad095/Zuvi` when linking/deploying (`railway link` → `railway config plan`). Also push the uncommitted Phase 6.2–6.8.4.3 changes to `main` before deploying, since Railway builds from the GitHub branch.

---

## 2. Monorepo Watch Pattern Audit & Fix

### Dependency Cross-Import Verification (Actual Repo Scan)
Scanned all non-generated `.ts`/`.tsx`/`.js`/`.mjs` files under `apps/`, `services/`, and `packages/` for `@zuvi/*` imports:

| Service | Internal `@zuvi/*` Dependencies | External Dependencies / Build Context |
|---|---|---|
| **`commerce-api`** | **`@zuvi/database`**, **`@zuvi/order-assurance`** | Root `package.json`, `package-lock.json`, `services/commerce-api/**` |
| **`mcp-server`** | **None** (0 `@zuvi/*` imports) | Root `package.json`, `package-lock.json`, `services/mcp-server/**` |
| **`genie-web`** | **None** (0 `@zuvi/*` imports) | Root `package.json`, `package-lock.json`, `apps/genie-web/**` |

### Issue Caught & Fixed
Railway's documented monorepo `watchPatterns` use **gitignore-style glob patterns evaluated from the repository root**, where **leading slashes (`/`)** anchor patterns strictly to the repo root. Previously, unanchored `"package.json"` and `"package-lock.json"` could match nested workspace manifests unnecessarily, and directory patterns lacked leading slashes.

**Updated all three services in [`.railway/railway.ts`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/.railway/railway.ts):**

- **`commerce-api`:**
  - `"/package.json"`
  - `"/package-lock.json"`
  - `"/packages/database/**"`
  - `"/packages/order-assurance/**"`
  - `"/services/commerce-api/**"`
- **`mcp-server`:**
  - `"/package.json"`
  - `"/package-lock.json"`
  - `"/services/mcp-server/**"`
- **`genie-web`:**
  - `"/package.json"`
  - `"/package-lock.json"`
  - `"/apps/genie-web/**"`

**Rebuild Guarantee:**
- Any change to root `package.json` or `package-lock.json` triggers rebuilds on **all 3 services**.
- Any change to `@zuvi/database` or `@zuvi/order-assurance` triggers a full rebuild of **`commerce-api`** (compiling `@zuvi/database` → `@zuvi/order-assurance` → `@zuvi/commerce-api`), preventing stale compiled code.
- Changes solely inside `apps/genie-web/**` or `services/mcp-server/**` rebuild only the affected service without triggering unnecessary cross-service rebuilds.

---

## 3. Re-Validation Results

| Check | Result |
|---|---|
| Strict `tsc --noEmit` vs. `railway@3.26.0` `.d.ts` | **PASS (`exit 0`, 0 errors)** |
| Runtime SDK evaluation + `validateGraph()` | **PASS (`exit 0`, `RAILWAY_SDK_GRAPH_VALIDATION_OK: 0 errors, resources = 3`)** |
| `git diff --check` | **PASS (`exit 0`, LF/CRLF warnings only)** |
| Remote `railway config plan` | **NOT RUN** (requires Railway CLI `>= 5.42.1` + linked project) |

---

## 4. Explicit Audit Verdict

**`PASS`** *(with deployment-stage note: remote `railway config plan` and live GitHub App repository authorization remain deployment-stage steps once a Railway project is created and linked).*

- Source configuration matches the verified remote repository (`kit29-25bad095/Zuvi`), branch (`main`), monorepo root (`/`), and official `railway@3.26.0` SDK API with zero invented fields.
- Watch patterns are anchored to the repository root with leading slashes (`/`) per documented Railway semantics and cover every verified workspace dependency so no shared-code change can leave a service stale.
