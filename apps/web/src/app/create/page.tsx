"use client";

import { useState } from "react";
import { parseTokenAmount } from "@ajochain/sdk";
import { getAjoClient } from "@/lib/stellar";

const TESTNET_USDC_SAC =
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

export default function CreateCirclePage() {
  const [name, setName] = useState("Lagos Builders Ajo");
  const [contribution, setContribution] = useState("100");
  const [collateral, setCollateral] = useState("200");
  const [maxMembers, setMaxMembers] = useState("4");
  const [roundDays, setRoundDays] = useState("7");
  const [creator, setCreator] = useState("");
  const [result, setResult] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = getAjoClient();
    if (!client) {
      setResult(
        "Deploy contracts/ajo-circle to Stellar Testnet and set NEXT_PUBLIC_AJO_CONTRACT_ID in apps/web/.env.local."
      );
      return;
    }

    try {
      const xdr = await client.buildCreateCircleTx({
        creator,
        name,
        token: process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID || TESTNET_USDC_SAC,
        contributionAmount: parseTokenAmount(contribution),
        collateralAmount: parseTokenAmount(collateral),
        maxMembers: Number(maxMembers),
        roundDurationSecs: BigInt(Number(roundDays) * 86400),
      });
      setResult(`Prepared Soroban tx XDR (${xdr.slice(0, 28)}…)`);
    } catch (err) {
      setResult(err instanceof Error ? err.message : "Failed to prepare tx");
    }
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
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
            placeholder="G..."
            required
            className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 font-mono text-sm"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Create Circle & Lock Collateral
        </button>

        {result && (
          <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
            {result}
          </p>
        )}
      </form>
    </div>
  );
}
