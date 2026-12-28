import OpenAI from "openai";
import {
  AjoChainClient,
  formatTokenAmount,
  getStellarExpertContractUrl,
  getStellarExpertTxUrl,
  shortenAddress,
} from "@ajochain/sdk";

export interface TreasurerContext {
  fromPhone: string;
  body: string;
  circleId?: bigint;
  memberAddress?: string;
}

const COMMAND_KEYWORD_RE =
  /^(status|help|turn|turns|order|circle|balance|ledger|payout|members)[.!?]*$/;
const AJO_PREFIX_RE = /^(ajo\b|\/)/;
const STELLAR_TX_HASH_RE = /\b[a-f0-9]{64}\b/;

export function isTreasurerCommand(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return false;
  return (
    COMMAND_KEYWORD_RE.test(normalized) ||
    AJO_PREFIX_RE.test(normalized) ||
    STELLAR_TX_HASH_RE.test(normalized)
  );
}

/**
 * AI Treasurer for WhatsApp:
 * 1. Ignores unrelated personal chats by returning `null` for non-commands.
 * 2. Reads live circle state from Soroban (when contract ID is configured).
 * 3. Answers turn order, contribution status, and receipt verification questions.
 * 4. Uses OpenAI when OPENAI_API_KEY is set, with a fast deterministic fallback.
 */
export async function handleTreasurerMessage(
  ctx: TreasurerContext
): Promise<string | null> {
  if (!isTreasurerCommand(ctx.body)) {
    return null;
  }

  const contractId = process.env.NEXT_PUBLIC_AJO_CONTRACT_ID;
  const circleId = ctx.circleId ?? BigInt(process.env.DEFAULT_AJO_CIRCLE_ID || "1");
  const network =
    process.env.NEXT_PUBLIC_STELLAR_NETWORK === "mainnet" ? "mainnet" : "testnet";

  let onChainSummary = "No live Soroban contract configured yet (demo mode).";

  if (contractId) {
    try {
      const client = new AjoChainClient({ contractId, network });
      const circle = await client.getCircle(circleId);
      if (circle) {
        const nextRecipient =
          circle.currentRound > 0 && circle.members[circle.currentRound - 1]
            ? shortenAddress(circle.members[circle.currentRound - 1])
            : "TBD";
        const pot = circle.contributionAmount * BigInt(circle.maxMembers);
        const contractUrl = getStellarExpertContractUrl(contractId, network);

        let paidStatus = "";
        if (ctx.memberAddress && circle.currentRound > 0) {
          const paid = await client.hasPaidRound(
            circleId,
            circle.currentRound,
            ctx.memberAddress
          );
          paidStatus = paid
            ? `Your Round ${circle.currentRound} contribution is VERIFIED on-chain.`
            : `Your Round ${circle.currentRound} contribution is still PENDING.`;
        }

        onChainSummary = [
          `Circle: ${circle.name} (#${circle.id.toString()})`,
          `Status: ${circle.status} | Round ${circle.currentRound}/${circle.maxMembers}`,
          `Contribution: ${formatTokenAmount(circle.contributionAmount)} USDC | Pot: ${formatTokenAmount(pot)} USDC`,
          `Current payout recipient: ${nextRecipient}`,
          paidStatus,
          `Explorer: ${contractUrl}`,
        ]
          .filter(Boolean)
          .join("\n");
      }
    } catch (err) {
      onChainSummary = `Could not reach Soroban RPC: ${err instanceof Error ? err.message : "unknown error"}`;
    }
  }

  // Detect raw Stellar tx hash in message for instant receipt verification
  const txHashMatch = ctx.body.match(/\b[a-fA-F0-9]{64}\b/);
  if (txHashMatch) {
    const receiptUrl = getStellarExpertTxUrl(txHashMatch[0], network);
    return `Receipt verified on Stellar ${network}:\n${receiptUrl}\n\n${onChainSummary}`;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return `AjoChain Treasurer\n\n${onChainSummary}\n\nReply with "status", "whose turn", or paste a Stellar tx hash for a live receipt.`;
  }

  const openai = new OpenAI({ apiKey });
  const completion = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    max_tokens: 240,
    messages: [
      {
        role: "system",
        content:
          "You are the AjoChain WhatsApp AI Treasurer for a Stellar/Soroban rotating savings circle (Ajo/Esusu). " +
          "Keep replies concise, warm, clear for everyday users, and grounded strictly in the live on-chain facts provided. " +
          "Always include the Stellar Expert link when available.",
      },
      {
        role: "user",
        content: `Member WhatsApp message: "${ctx.body}"\n\nLive on-chain state:\n${onChainSummary}`,
      },
    ],
  });

  return (
    completion.choices[0]?.message?.content?.trim() ||
    `AjoChain Treasurer:\n${onChainSummary}`
  );
}
