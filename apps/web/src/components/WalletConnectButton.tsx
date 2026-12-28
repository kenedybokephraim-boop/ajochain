"use client";

import { useState } from "react";
import { Fingerprint, Wallet, LogOut, Copy, Check } from "lucide-react";
import { shortenAddress } from "@ajochain/sdk";
import {
  connectFreighter,
  connectPasskeyWallet,
  type ConnectedWallet,
} from "@/lib/stellar";

interface Props {
  wallet: ConnectedWallet | null;
  onConnect: (wallet: ConnectedWallet) => void;
  onDisconnect: () => void;
}

export function WalletConnectButton({
  wallet,
  onConnect,
  onDisconnect,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCopy(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors in unsupported contexts
    }
  }

  async function handleConnect(mode: "passkey" | "freighter") {
    setBusy(true);
    setError(null);
    try {
      const connected =
        mode === "passkey"
          ? await connectPasskeyWallet()
          : await connectFreighter();
      onConnect(connected);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed");
    } finally {
      setBusy(false);
    }
  }

  if (wallet) {
    return (
      <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm sm:w-auto sm:justify-start">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
          <div className="min-w-0 leading-tight">
            <p className="font-semibold text-emerald-950">{wallet.label}</p>
            <div className="flex items-center gap-1.5">
              <p className="truncate font-mono text-xs text-emerald-800">
                {shortenAddress(wallet.address, 5)}
              </p>
              <button
                type="button"
                onClick={() => handleCopy(wallet.address)}
                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                title="Copy address"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied!
                  </>
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDisconnect}
          className="ml-2 shrink-0 rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-100"
          title="Disconnect"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
      <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleConnect("passkey")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60"
        >
          <Fingerprint className="h-4 w-4" />
          Passkey
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleConnect("freighter")}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60"
        >
          <Wallet className="h-4 w-4" />
          Freighter
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
