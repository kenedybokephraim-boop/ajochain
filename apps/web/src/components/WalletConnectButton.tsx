"use client";

import { useState } from "react";
import { Fingerprint, Wallet, LogOut } from "lucide-react";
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
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
        <span className="h-2 w-2 rounded-full bg-emerald-600" />
        <div className="leading-tight">
          <p className="font-semibold text-emerald-950">{wallet.label}</p>
          <p className="font-mono text-xs text-emerald-800">
            {shortenAddress(wallet.address, 5)}
          </p>
        </div>
        <button
          type="button"
          onClick={onDisconnect}
          className="ml-2 rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-100"
          title="Disconnect"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleConnect("passkey")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60"
        >
          <Fingerprint className="h-4 w-4" />
          Passkey
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleConnect("freighter")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60"
        >
          <Wallet className="h-4 w-4" />
          Freighter
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
