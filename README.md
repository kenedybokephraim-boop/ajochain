# AjoChain

Trustless rotating savings circles (**Ajo / Esusu**) on **Stellar Soroban**, paired with a **Passkey / Freighter** Next.js dashboard and a **WhatsApp AI Treasurer** that verifies on-chain contributions and replies with live Stellar Expert receipts.

Built for **Stellar Hacks: Full Orbit (Dec 14–29, 2026)**.

## Monorepo Layout

- `contracts/ajo-circle` — Soroban Rust smart contract (`create_circle`, `join_circle`, `contribute`, `slash_and_advance`, read queries + unit tests).
- `packages/sdk` — `@ajochain/sdk` typed TypeScript wrapper + Stellar Expert receipt helpers.
- `apps/web` — Next.js 15 mobile-first dashboard + `/api/whatsapp` Twilio AI Treasurer webhook.

## Quickstart

```bash
# 1. Run Soroban unit tests
cargo test --manifest-path contracts/ajo-circle/Cargo.toml

# 2. Build & deploy contract to Stellar Testnet
stellar contract build --manifest-path contracts/ajo-circle/Cargo.toml
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/ajo_circle.wasm \
  --source <your-funded-testnet-key> \
  --network testnet

# 3. Configure environment
cp .env.example apps/web/.env.local
# Paste the deployed contract ID into NEXT_PUBLIC_AJO_CONTRACT_ID

# 4. Install JS dependencies and start Next.js
pnpm install
pnpm dev
```

## WhatsApp Sandbox Setup

1. Open Twilio Console → Messaging → Try it out → Send a WhatsApp message.
2. Deploy `apps/web` to Vercel (or tunnel locally with `ngrok http 3000`).
3. Set the Sandbox **When a message comes in** webhook URL to:
   `https://<your-domain>/api/whatsapp` (HTTP POST).
4. Text `"status"`, `"whose turn is it?"`, or paste a Testnet tx hash to get a live Stellar Expert receipt.
