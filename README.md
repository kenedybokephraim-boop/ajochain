# AjoChain

**Trustless Rotating Savings Circles (Ajo / Esusu) on Stellar Soroban** — combining **Guarantor Vouching** social collateral, automatic **50/50 default slashing**, a **Passkey / Freighter** Next.js dashboard, and a **WhatsApp AI Treasurer** that verifies on-chain contributions with live Stellar Expert receipts.

Built for **Stellar Hacks: Full Orbit (Dec 14–29, 2026)**.

---

## The Problem

Rotating savings circles (*Ajo* / *Esusu* / *Chama* / *Tanda*) move billions of dollars annually across emerging markets, yet still fail for two reasons:

1. **Custodian & default risk:** A human treasurer holds the pool—or a member collects an early payout and disappears before later rounds.
2. **Collateral exclusion:** Requiring 100% upfront crypto collateral locks out newcomers who need rotating savings the most.

## What Makes AjoChain Stand Out

- **Zero-Custodian Soroban Escrow:** Every contribution, payout rotation, and collateral refund is enforced deterministically on Stellar Soroban—no human treasurer ever touches funds.
- **Guarantor Vouching (Social Collateral):** Trusted peers can call `vouch_for_member` to stake partial (or full) collateral on behalf of a newcomer while a circle is `Open`, lowering the upfront deposit required to join.
- **50/50 Automatic Slashing:** If a vouched member misses a round deadline, anyone (or the AI Treasurer) can trigger `slash_and_advance`. The contract splits the missed contribution **50/50** between the member's collateral and the guarantor's vouched stake (spilling any shortfall to whichever side still holds locked funds), ensuring the round's beneficiary is always paid in full. On circle completion, all unslashed collateral is automatically refunded to both members and guarantors.
- **Accessible UX (WhatsApp + Passkeys):** Designed for real-world, low-tech-literacy users—members check turn order and verify transaction hashes directly on WhatsApp and sign transactions via Passkey Smart Accounts or Freighter.

---

## Live Stellar Testnet Deployment

| Resource | Value / Link |
|---|---|
| **Network** | Stellar Testnet (`Test SDF Network ; September 2015`) |
| **Contract ID (`ajo_circle`)** | `CAW2DDHGOKABIVRUXXCQKF2HHBOYZZ3LW5QZTM5O2HXOKSAF6TSJJN2T` |
| **Stellar Lab (Inspect & Invoke)** | https://lab.stellar.org/r/testnet/contract/CAW2DDHGOKABIVRUXXCQKF2HHBOYZZ3LW5QZTM5O2HXOKSAF6TSJJN2T |
| **Stellar Expert (Contract)** | https://stellar.expert/explorer/testnet/contract/CAW2DDHGOKABIVRUXXCQKF2HHBOYZZ3LW5QZTM5O2HXOKSAF6TSJJN2T |
| **Deploy Transaction** | https://stellar.expert/explorer/testnet/tx/ac7c0ae3362ec345dd6a38e69ca6e9859269c5a43548d9225a4040b545d1276a |

---

## Monorepo Structure

```text
ajochain/
├── contracts/
│   └── ajo-circle/        # Soroban Rust smart contract + 8 unit tests
│       └── src/
│           ├── lib.rs     # create_circle, vouch_for_member, join_circle, contribute, slash_and_advance, queries
│           ├── types.rs   # Circle, MemberState, Vouch, CircleStatus, AjoError
│           └── test.rs    # Full rotation, slashing, double-pay, non-member, early-slash & guarantor split tests
├── packages/
│   └── sdk/               # @ajochain/sdk — typed Soroban client, XDR builders, Stellar Expert receipt helpers
└── apps/
    └── web/               # Next.js 15 mobile-first dashboard + /api/whatsapp Twilio AI Treasurer webhook
```

---

## Local Setup & Verification

### Prerequisites
- Rust (`wasm32-unknown-unknown` target) & [Stellar CLI](https://developers.stellar.org/docs/tools/cli)
- Node.js 20+ & `pnpm`

### 1. Run Soroban Contract Tests (8/8 Passing)
```bash
cargo test --manifest-path contracts/ajo-circle/Cargo.toml
```

### 2. Build the Release WASM
```bash
cargo build --manifest-path contracts/ajo-circle/Cargo.toml \
  --target wasm32-unknown-unknown --release
```

### 3. Configure Environment & Run the Next.js App
```bash
cp .env.example apps/web/.env.local
# Set NEXT_PUBLIC_AJO_CONTRACT_ID=CAW2DDHGOKABIVRUXXCQKF2HHBOYZZ3LW5QZTM5O2HXOKSAF6TSJJN2T

pnpm install
pnpm typecheck
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the dashboard and `/create` to launch a new Ajo circle.

### 4. WhatsApp AI Treasurer Webhook
- Local endpoint: `POST http://localhost:3000/api/whatsapp` (Twilio `application/x-www-form-urlencoded`)
- Health check: `GET http://localhost:3000/api/whatsapp`
- For Vercel deployment, set **Root Directory** to `apps/web`, configure the env vars from `.env.example`, and point your Twilio WhatsApp Sandbox webhook to `https://<your-vercel-domain>/api/whatsapp`.
