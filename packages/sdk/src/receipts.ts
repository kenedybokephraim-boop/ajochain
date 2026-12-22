import type { ReceiptLink, StellarNetwork } from "./types";

const STROOPS_PER_UNIT = 10_000_000n;

export function getStellarExpertTxUrl(
  txHash: string,
  network: StellarNetwork = "testnet"
): string {
  const path = network === "mainnet" ? "public" : "testnet";
  return `https://stellar.expert/explorer/${path}/tx/${txHash}`;
}

export function getStellarExpertContractUrl(
  contractId: string,
  network: StellarNetwork = "testnet"
): string {
  const path = network === "mainnet" ? "public" : "testnet";
  return `https://stellar.expert/explorer/${path}/contract/${contractId}`;
}

export function buildReceipt(
  txHash: string,
  network: StellarNetwork = "testnet"
): ReceiptLink {
  return {
    txHash,
    explorerUrl: getStellarExpertTxUrl(txHash, network),
    network,
  };
}

/** Format 7-decimal Stellar token stroops (e.g. USDC/XLM) into a human string. */
export function formatTokenAmount(stroops: bigint, decimals = 2): string {
  const whole = stroops / STROOPS_PER_UNIT;
  const frac = (stroops % STROOPS_PER_UNIT).toString().padStart(7, "0");
  return `${whole.toString()}.${frac.slice(0, decimals)}`;
}

/** Parse a human decimal amount (e.g. "50" or "25.5") into 7-decimal stroops. */
export function parseTokenAmount(amount: string | number): bigint {
  const normalized = String(amount).trim();
  const [whole = "0", frac = ""] = normalized.split(".");
  const paddedFrac = frac.padEnd(7, "0").slice(0, 7);
  return BigInt(whole) * STROOPS_PER_UNIT + BigInt(paddedFrac);
}

export function shortenAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 2) return address;
  return `${address.slice(0, chars + 1)}…${address.slice(-chars)}`;
}
