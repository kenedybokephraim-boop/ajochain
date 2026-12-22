import { AjoChainClient } from "@ajochain/sdk";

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
