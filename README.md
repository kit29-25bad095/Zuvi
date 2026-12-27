# Zuvi — Think. Check. Order.

**An AI-powered food ordering agent with verifiable order assurance.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen)](https://genie-web-production-bd0ca140.up.railway.app/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/Protocol-MCP-purple)](https://modelcontextprotocol.io/)

**Live Demo:** https://genie-web-production-bd0ca140.up.railway.app/  
**Repository:** https://github.com/kit29-25bad095/Zuvi

---

## 1. What is Zuvi?

Zuvi is a conversational food-ordering agent that helps users discover restaurants, explore menus, manage carts, review orders, and track deliveries using natural language.

Unlike a conventional chatbot that simply recommends food, Zuvi connects conversational AI to a real commerce backend through the **Model Context Protocol (MCP)**.

Its central design principle is:

> The AI can understand and assist with an order, but deterministic backend systems must validate it before it is placed.

Zuvi combines Gemini-powered conversational interaction with an Order Assurance Engine, a persistent Constraint Ledger, and an Order Assurance Passport.

The result is a food-ordering workflow designed around user intent, explicit confirmation, and verifiable safety checks.

## 2. Why Zuvi?

Food ordering involves more than selecting dishes. Users may have:

- Dietary restrictions.
- Food allergies and ingredient sensitivities.
- Budget constraints.
- Restaurant and delivery preferences.
- Requirements that change during a conversation.

A conversational model alone should not be trusted to enforce these constraints.

Zuvi separates natural-language understanding from critical commerce decisions.

| Challenge | Zuvi's approach |
|---|---|
| Understanding natural language | Gemini-powered assistant |
| Accessing commerce functionality | Authenticated MCP tools |
| Remembering user restrictions | Persistent Constraint Ledger |
| Validating an order | Deterministic Order Assurance Engine |
| Recording assurance results | Order Assurance Passport |
| Preventing accidental ordering | Preview and explicit confirmation |
| Handling untrusted restaurant text | Prompt-injection detection and isolation |

## 3. Core Features

### Conversational food discovery
- Search restaurants and menus.
- Discover food using natural-language requests.
- Apply cuisine, dietary, price, rating, and delivery-related filters.
- Support multi-turn ordering conversations.

### Commerce workflow
- User authentication and profile management.
- Dietary preferences and allergen configuration.
- Address management.
- Per-user carts and orders.
- Cart modification and order previews.
- Explicit order confirmation.
- Order lifecycle simulation and tracking.

### Order assurance
- Deterministic dietary validation.
- Allergen restriction enforcement.
- Budget constraint checks.
- Missing-information handling.
- Explicit confirmation for orders exceeding the configured high-value threshold.
- Assurance records associated with order decisions.

### MCP integration
Zuvi exposes commerce capabilities through an authenticated remote MCP server.

The eight registered tools are:

| Tool | Purpose |
|---|---|
| `search_restaurants` | Discover matching restaurants |
| `get_menu` | Retrieve restaurant menu information |
| `add_to_cart` | Add selected dishes to a cart |
| `view_cart` | Inspect the current cart |
| `preview_order` | Validate and preview an order |
| `place_order` | Place an explicitly confirmed order |
| `track_order` | Retrieve order status |
| `cancel_order` | Request order cancellation |

Order placement requires a valid, unexpired confirmation identifier. A conversational response alone cannot authorize an order.

## 4. Architecture

Zuvi uses a modular TypeScript monorepo architecture.

```text
                    User
                     |
                     v
              Genie Web App
              Next.js / React
                     |
                     v
             Gemini Assistant
                     |
                     v
                MCP Client
                     |
                     v
             Remote MCP Server
             Streamable HTTP
                     |
                     v
             Commerce Backend
              Node.js / API
                     |
          +----------+----------+
          |          |          |
          v          v          v
       Users       Carts      Orders
          |          |          |
          +----------+----------+
                     |
                     v
              PostgreSQL
                  Neon
                     |
          +----------+----------+
          |                     |
          v                     v
   Constraint Ledger      Order Assurance
                                Engine
                                  |
                                  v
                         Assurance Passport
```

### Main components

| Component | Responsibility |
|---|---|
| Genie Web | Conversational user interface |
| Gemini Assistant | Natural-language interpretation and orchestration |
| MCP Server | Authenticated tool interface |
| Commerce API | Business logic and commerce operations |
| PostgreSQL / Neon | Persistent application data |
| Constraint Ledger | Versioned user restrictions |
| Order Assurance Engine | Deterministic order validation |
| Order Assurance Passport | Recorded assurance information |

### Design principle

Gemini is responsible for understanding user intent and selecting appropriate tools.

The backend is responsible for enforcing business rules, validating restrictions, and authorizing consequential actions.

This separation prevents the language model from becoming the authority for safety-critical order decisions.

## 5. Order Assurance Engine

The Order Assurance Engine (OAE) is Zuvi's deterministic validation layer.

Before an order is placed, the system evaluates applicable constraints against the proposed order.

Its checks include:

1. Dietary compatibility.
2. Allergen restrictions.
3. Budget constraints.
4. Availability of required validation information.
5. Confirmation requirements.

The engine distinguishes between:

- **PASS:** Available information satisfies the configured checks.
- **BLOCK:** A known restriction is violated.
- **UNCERTAIN:** Required information is missing or insufficient.

The assistant cannot override a deterministic backend restriction by changing its natural-language response.

### Constraint Ledger

The Constraint Ledger stores persistent user constraints and maintains version information.

It supports optimistic concurrency checks and binds order confirmation to the relevant ledger version and hash.

If constraints change after an order preview, the system can reject confirmation with `CONSTRAINTS_CHANGED` rather than silently using stale validation.

### Order Assurance Passport

The Order Assurance Passport records assurance information associated with the ordering workflow.

Together, the OAE, Constraint Ledger, and Passport provide a structured way to separate conversational recommendations from validated commerce decisions.

## 6. Security and Trust

Zuvi treats restaurant descriptions and other externally supplied text as untrusted input.

Security measures include:

- Detection and isolation of seeded prompt-injection patterns.
- Separation of untrusted descriptive text from structured restaurant metadata.
- Deterministic backend enforcement of dietary and allergen restrictions.
- Per-user authentication and data scoping.
- Bearer-token authentication for MCP access.
- Host and Origin validation for the MCP HTTP endpoint.
- Explicit order confirmation.
- Expiring confirmation identifiers.
- Constraint-version validation during order confirmation.

Prompt-injection detection is defense-in-depth, not a guarantee that every possible adversarial input can be identified.

## 7. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19 |
| Language | TypeScript |
| AI | Google Gemini |
| Agent integration | Model Context Protocol |
| MCP transport | Streamable HTTP |
| Backend | Node.js, Express |
| Database | PostgreSQL, Neon |
| ORM | Drizzle ORM |
| Deployment | Railway |
| Validation | Zod |
| Testing | TypeScript-based unit and integration tests |

## 8. Evaluation and Testing

Zuvi includes unit, security, MCP, and custom benchmark tests.

### Custom benchmark

The recorded custom benchmark contains 30 scenarios.

| Metric | Recorded result |
|---|---:|
| Scenarios completed | 30/30 |
| Task success | 100% |
| Constraint violations | 0 |
| Total tool calls | 57 |
| Average tool calls | 1.9 |
| Average latency, including cold retries | 2,361 ms |
| Average warm latency | 944 ms |
| Maximum recorded latency | 23,248 ms |

**Important:** These are results from the recorded custom benchmark, not an independently verified reproduction of the official competition evaluation set. The benchmark predates the latest prompt-injection hardening changes.

Token-level cost measurement and a complete official-intent evaluation remain outstanding.

### Selected automated test coverage

The project includes tests for:

- Order assurance validators.
- Order assurance engine behavior.
- Constraint ledger behavior.
- Assistant security and prompt-injection handling.
- Commerce API security.
- MCP client integration.
- MCP host and Origin validation.
- Restaurant discovery tools.
- Cart tools.
- Order tools.
- Order tracking tools.

Test results are maintained alongside the relevant project evidence and documentation.

## 9. Deployment

The application is deployed using Railway.

| Service | Deployment |
|---|---|
| Genie Web | Public |
| Commerce API | Private |
| MCP Server | Private until public domain configuration is completed |

**Live web application:**  
https://genie-web-production-bd0ca140.up.railway.app/

The Commerce API remains private. The MCP server's public domain configuration is a separate deployment requirement; the public web URL must not be mistaken for the MCP endpoint.

The remote MCP endpoint will be documented here after its public domain has been generated and its authenticated connectivity verified:

`https://<verified-mcp-domain>/mcp`

## 10. Running Locally

### Prerequisites

- Node.js 24 or a compatible supported version.
- npm.
- PostgreSQL database.
- Gemini API credentials for AI-assisted functionality.

### Setup

```bash
git clone https://github.com/kit29-25bad095/Zuvi.git
cd Zuvi
npm install
```

Configure the required environment variables using the repository's `.env.example` files and service documentation.

Do not commit API keys, database credentials, bearer tokens, or other secrets.

Use the scripts and commands documented in the individual workspace `package.json` files to run the Genie Web, Commerce API, and MCP server.

## 11. Repository Structure

```text
Zuvi/
├── apps/
│   └── genie-web/
├── services/
│   ├── commerce-api/
│   └── mcp-server/
├── packages/
│   └── order-assurance/
├── evals/
│   └── custom-tests/
├── tests/
│   └── unit/
├── evidence/
├── docs/
├── .railway/
├── ARCHITECTURE.md
└── README.md
```

The repository is organized around separate application, service, shared-package, evaluation, and test responsibilities.

## 12. Project Status and Limitations

Zuvi has implemented its main conversational commerce workflow, MCP tools, deterministic order assurance, persistent constraint handling, and security controls.

Some deployment and evaluation tasks remain distinct from implementation completion:

- Public MCP domain generation and external-client connectivity verification.
- External evaluator access to the evaluation-token endpoint.
- Complete reproduction of the official evaluation intent set.
- Token and cost measurement.
- Full production end-to-end verification of every authenticated ordering path.

These limitations are documented to distinguish implemented functionality from independently verified deployment behavior.

## 13. Project Information

**Project:** Zuvi  
**Tagline:** Think. Check. Order.  
**Challenge:** Twiggy Genie — Order food from any AI assistant over MCP  
**Repository:** https://github.com/kit29-25bad095/Zuvi  
**Live application:** https://genie-web-production-bd0ca140.up.railway.app/

---

*Zuvi explores a trust-first approach to AI-powered commerce: conversational intelligence for understanding intent, deterministic systems for enforcing constraints, and explicit user confirmation for consequential actions.*
