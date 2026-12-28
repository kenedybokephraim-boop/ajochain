"use client";

import { ShieldCheck, Clock, ArrowUpRight, Sparkles, Loader2 } from "lucide-react";
import { formatTokenAmount, shortenAddress, type Circle } from "@ajochain/sdk";

interface Props {
  circle: Circle;
  onContribute: () => void;
  contributing?: boolean;
  isLiveOnChain: boolean;
}

export function CircleOverviewCard({
  circle,
  onContribute,
  contributing,
  isLiveOnChain,
}: Props) {
  const pot = circle.contributionAmount * BigInt(circle.maxMembers);
  const currentRecipient =
    circle.currentRound > 0
      ? circle.members[circle.currentRound - 1]
      : circle.members[0];

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
              {circle.status}
            </span>
            <span className="text-xs text-stone-500">
              {isLiveOnChain ? "Live Soroban Testnet" : "Demo Preview"}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-stone-900">
            {circle.name}
          </h1>
          <p className="text-sm text-stone-500">
            Round {circle.currentRound} of {circle.maxMembers} · Collateral{" "}
            {formatTokenAmount(circle.collateralAmount)} USDC locked per member
          </p>
        </div>

        <button
          type="button"
          disabled={contributing || circle.status !== "Active"}
          onClick={onContribute}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50 sm:w-auto"
        >
          {contributing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {contributing
            ? "Submitting..."
            : `Pay ${formatTokenAmount(circle.contributionAmount)} USDC`}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-stone-50 p-3.5">
          <p className="text-xs font-medium text-stone-500">Round Pot</p>
          <p className="mt-1 text-xl font-bold text-stone-900">
            {formatTokenAmount(pot)} <span className="text-sm font-medium text-stone-500">USDC</span>
          </p>
        </div>

        <div className="rounded-xl bg-stone-50 p-3.5">
          <p className="flex items-center gap-1 text-xs font-medium text-stone-500">
            <ArrowUpRight className="h-3.5 w-3.5 text-emerald-700" />
            Next Payout Recipient
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-stone-900">
            {currentRecipient ? shortenAddress(currentRecipient, 6) : "—"}
          </p>
        </div>

        <div className="rounded-xl bg-stone-50 p-3.5">
          <p className="flex items-center gap-1 text-xs font-medium text-stone-500">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            Total Distributed
          </p>
          <p className="mt-1 text-xl font-bold text-stone-900">
            {formatTokenAmount(circle.totalDistributed)}{" "}
            <span className="text-sm font-medium text-stone-500">USDC</span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
        <span>
          Missed contributions are automatically covered from the defaulter&apos;s
          locked Soroban collateral — the pot is always paid in full.
        </span>
      </div>
    </section>
  );
}
