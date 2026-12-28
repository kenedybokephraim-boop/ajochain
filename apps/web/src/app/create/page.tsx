"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { parseTokenAmount, type ReceiptLink } from "@ajochain/sdk";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import {
  connectFreighter,
  getAjoClient,
  prependStoredReceipt,
  signTransactionXdr,
  submitSignedXdr,
  type ConnectedWallet,
} from "@/lib/stellar";

const TESTNET_USDC_SAC =
  "CCO6SQBJ5JC47QA5N4ZJOPAVOG4VEIMZYKT3TO7ILRGIJNVJHJOLMAKF";

export default function CreateCirclePage() {
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [name, setName] = useState("Lagos Builders Ajo");
  const [contribution, setContribution] = useState("100");
  const [collateral, setCollateral] = useState("200");
  const [maxMembers, setMaxMembers] = useState("4");
  const [roundDays, setRoundDays] = useState("7");
  const [creator, setCreator] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptLink | null>(null);

  function handleWalletConnect(connected: ConnectedWallet) {
    setWallet(connected);
    setCreator(connected.address);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getAjoClient();
    if (!client) {
      setStatus(
        "Deploy contracts/ajo-circle to Stellar Testnet and set NEXT_PUBLIC_AJO_CONTRACT_ID in apps/web/.env.local."
      );
      return;
    }

    setSubmitting(true);
    setReceipt(null);
    setStatus("Connecting wallet & preparing Soroban transaction…");

    try {
      let activeWallet = wallet;
      if (!activeWallet) {
        activeWallet = await connectFreighter();
        handleWalletConnect(activeWallet);
      }

      const creatorAddress = creator.trim() || activeWallet.address;
      const unsignedXdr = await client.buildCreateCircleTx({
        creator: creatorAddress,
        name,
        token: process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID || TESTNET_USDC_SAC,
        contributionAmount: parseTokenAmount(contribution),
        collateralAmount: parseTokenAmount(collateral),
        maxMembers: Number(maxMembers),
        roundDurationSecs: BigInt(Number(roundDays) * 86400),
      });

      setStatus(`Waiting for ${activeWallet.label} signature…`);
      const signedXdr = await signTransactionXdr(unsignedXdr, activeWallet.mode);

      setStatus("Submitting to Stellar Testnet & polling confirmation…");
      const confirmed = await submitSignedXdr(client, signedXdr);
      prependStoredReceipt({
        txHash: confirmed.txHash,
        label: `${name} Created`,
        actor: creatorAddress,
        amount: `Collateral Locked (${Number(collateral).toFixed(2)} USDC)`,
        timestamp: "Just now",
      });
      setReceipt(confirmed);
      setStatus("Circle created and collateral locked on Stellar Testnet!");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to create circle");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div>
          <p className="text-sm font-semibold text-stone-900">Creator Wallet</p>
          <p className="text-xs text-stone-500">
            Connect Freighter or Passkey to sign &amp; lock collateral.
          </p>
        </div>
        <WalletConnectButton
          wallet={wallet}
          onConnect={handleWalletConnect}
          onDisconnect={() => setWallet(null)}
        />
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <h1 className="text-xl font-bold text-stone-900">Create an Ajo Circle</h1>
        <p className="mt-1 text-sm text-stone-500">
          Your collateral locks immediately on Soroban. The circle starts Round 1
          automatically when all seats fill.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">
              Circle Name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Contribution (USDC)
              </label>
              <input
                type="number"
                min="1"
                value={contribution}
                onChange={(e) => setContribution(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Collateral Lock (USDC)
              </label>
              <input
                type="number"
                min="1"
                value={collateral}
                onChange={(e) => setCollateral(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Members
              </label>
              <input
                type="number"
                min="2"
                max="50"
                value={maxMembers}
                onChange={(e) => setMaxMembers(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Round Length (Days)
              </label>
              <input
                type="number"
                min="1"
                value={roundDays}
                onChange={(e) => setRoundDays(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700">
              Creator Stellar Address (G… or C…)
            </label>
            <input
              value={creator}
              onChange={(e) => setCreator(e.target.value)}
              placeholder="Connect wallet above or paste G..."
              required
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Submitting to Stellar Testnet…" : "Create Circle & Lock Collateral"}
          </button>

          {status && (
            <div className="rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
              <p>{status}</p>
              {receipt && (
                <p className="mt-2 font-mono break-all text-emerald-800">
                  Tx Hash: {receipt.txHash}{" "}
                  <a
                    href={receipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-sans font-semibold underline"
                  >
                    View on Stellar Expert
                  </a>
                </p>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
