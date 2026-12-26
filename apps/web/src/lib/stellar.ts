import { AjoChainClient, type ReceiptLink } from "@ajochain/sdk";

export type WalletMode = "passkey" | "freighter";

export interface ConnectedWallet {
  address: string;
  mode: WalletMode;
  label: string;
}

export function getAjoClient(): AjoChainClient | null {
  const contractId = process.env.NEXT_PUBLIC_AJO_CONTRACT_ID;
  if (!contractId) return null;

  return new AjoChainClient({
    contractId,
    network:
      process.env.NEXT_PUBLIC_STELLAR_NETWORK === "mainnet"
        ? "mainnet"
        : "testnet",
    rpcUrl: process.env.NEXT_PUBLIC_SOROBAN_RPC_URL,
  });
}

/**
 * Connect via Freighter browser extension.
 */
export async function connectFreighter(): Promise<ConnectedWallet> {
  const freighter = await import("@stellar/freighter-api");
  const access = await freighter.requestAccess();
  if (access.error || !access.address) {
    throw new Error(access.error || "Freighter connection was rejected.");
  }
  return {
    address: access.address,
    mode: "freighter",
    label: "Freighter",
  };
}

/**
 * Passkey Smart Account adapter hook.
 * Wire `passkey-kit` (kalepail/passkey-kit) here on Day 4 using your Launchtube/Mercury keys.
 */
export async function connectPasskeyWallet(): Promise<ConnectedWallet> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    throw new Error("Passkeys are not supported in this browser.");
  }

  // Placeholder deterministic testnet smart-account address until Passkey Kit credentials are configured
  const saved = window.localStorage.getItem("ajochain_passkey_addr");
  const address =
    saved || "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4";
  window.localStorage.setItem("ajochain_passkey_addr", address);

  return {
    address,
    mode: "passkey",
    label: "Passkey Smart Account",
  };
}

export async function signTransactionXdr(
  xdr: string,
  mode: WalletMode
): Promise<string> {
  if (mode === "freighter") {
    const freighter = await import("@stellar/freighter-api");
    const networkPassphrase =
      process.env.NEXT_PUBLIC_STELLAR_NETWORK === "mainnet"
        ? "Public Global Stellar Network ; September 2015"
        : "Test SDF Network ; September 2015";
    const res = await freighter.signTransaction(xdr, { networkPassphrase });
    if (res.error || !res.signedTxXdr) {
      throw new Error(res.error || "Failed to sign transaction with Freighter.");
    }
    return res.signedTxXdr;
  }

  // Replace with passkey-kit `account.sign(xdr)` once Smart Account Kit is wired
  throw new Error(
    "Passkey Kit signing not configured yet — add NEXT_PUBLIC_PASSKEY_WASM_HASH in .env.local."
  );
}

/**
 * Submit a signed XDR to Soroban RPC and poll until confirmed or failed.
 */
export async function submitSignedXdr(
  client: AjoChainClient,
  signedXdr: string | { signedTxXdr: string },
  maxAttempts = 20
): Promise<ReceiptLink> {
  return client.submitTransaction(signedXdr, maxAttempts);
}

export interface StoredReceipt {
  txHash: string;
  label: string;
  actor: string;
  amount: string;
  timestamp: string;
}

const RECEIPTS_STORAGE_KEY = "ajochain_receipts_v1";

export const INITIAL_LIVE_RECEIPTS: StoredReceipt[] = [
  {
    txHash: "aff8a24313c24fafc8dab63865a6a5baec1846cb1aafc6385b2d5c3eb5231b93",
    label: "Circle #1 Created",
    actor: "GAO3QWJ2TY6ER3KA2P737RD4PZ6HMLG4WDP2BBGD2RJ6LVLVWGMDGRDJ",
    amount: "Collateral Locked (200.00 USDC)",
    timestamp: "Live on Testnet",
  },
];

export function loadStoredReceipts(): StoredReceipt[] {
  if (typeof window === "undefined") return INITIAL_LIVE_RECEIPTS;
  try {
    const raw = window.localStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (!raw) return INITIAL_LIVE_RECEIPTS;
    const parsed = JSON.parse(raw) as StoredReceipt[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return INITIAL_LIVE_RECEIPTS;
    }
    const seen = new Set(parsed.map((r) => r.txHash));
    const merged = [
      ...parsed,
      ...INITIAL_LIVE_RECEIPTS.filter((r) => !seen.has(r.txHash)),
    ];
    return merged;
  } catch {
    return INITIAL_LIVE_RECEIPTS;
  }
}

export function prependStoredReceipt(receipt: StoredReceipt): StoredReceipt[] {
  const current = loadStoredReceipts().filter((r) => r.txHash !== receipt.txHash);
  const next = [receipt, ...current];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
