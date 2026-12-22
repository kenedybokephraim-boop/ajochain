"use client";

import { useEffect, useState } from "react";
import type { Circle } from "@ajochain/sdk";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { CircleOverviewCard } from "@/components/CircleOverviewCard";
import { PayoutQueue, type QueueMemberRow } from "@/components/PayoutQueue";
import { ReceiptFeed, type ReceiptItem } from "@/components/ReceiptFeed";
import {
  getAjoClient,
  signTransactionXdr,
  type ConnectedWallet,
} from "@/lib/stellar";

const DEMO_CIRCLE: Circle = {
  id: 1n,
  name: "Lagos Builders Ajo",
  creator: "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR",
  token: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  contributionAmount: 100_0000000n,
  collateralAmount: 200_0000000n,
  maxMembers: 4,
  roundDurationSecs: 604800n,
  currentRound: 2,
  roundDeadline: BigInt(Math.floor(Date.now() / 1000) + 259200),
  status: "Active",
  members: [
    "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR",
    "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ",
    "GDQNY3PBOJOKYZSRMK2S7LHHGWZIUISD4QORETLMXEWXBI7KFZZMKTL3",
    "GAIH3ULLFQ4DGSECF2AR555KZ4KNDGEKN4AFI4SU2M7B43MGK3QJZNSR",
  ],
  totalDistributed: 400_0000000n,
};

const DEMO_ROWS: QueueMemberRow[] = DEMO_CIRCLE.members.map((address, i) => ({
  address,
  turn: i + 1,
  paidCurrentRound: i < 2,
  receivedPayout: i === 0,
  missedRounds: 0,
}));

const DEMO_RECEIPTS: ReceiptItem[] = [
  {
    txHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    label: "Round 1 Payout",
    actor: DEMO_CIRCLE.members[0],
    amount: "400.00 USDC",
    timestamp: "2 days ago",
  },
  {
    txHash: "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
    label: "Round 2 Contribution",
    actor: DEMO_CIRCLE.members[1],
    amount: "100.00 USDC",
    timestamp: "3 hours ago",
  },
];

export default function DashboardPage() {
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [circle, setCircle] = useState<Circle>(DEMO_CIRCLE);
  const [rows, setRows] = useState<QueueMemberRow[]>(DEMO_ROWS);
  const [isLiveOnChain, setIsLiveOnChain] = useState(false);
  const [contributing, setContributing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const client = getAjoClient();
    if (!client) return;

    let cancelled = false;
    (async () => {
      try {
        const fetched = await client.getCircle(1n);
        if (!fetched || cancelled) return;
        setCircle(fetched);
        setIsLiveOnChain(true);

        const memberRows = await Promise.all(
          fetched.members.map(async (address, idx) => {
            const [state, paid] = await Promise.all([
              client.getMember(fetched.id, address),
              fetched.currentRound > 0
                ? client.hasPaidRound(fetched.id, fetched.currentRound, address)
                : Promise.resolve(false),
            ]);
            return {
              address,
              turn: idx + 1,
              paidCurrentRound: paid,
              receivedPayout: state?.hasReceivedPayout ?? false,
              missedRounds: state?.missedRounds ?? 0,
            };
          })
        );
        if (!cancelled) setRows(memberRows);
      } catch {
        // Stay on demo fallback if RPC or contract ID isn't live yet
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleContribute() {
    if (!wallet) {
      setStatusMessage("Connect your Passkey or Freighter wallet first.");
      return;
    }
    const client = getAjoClient();
    if (!client) {
      setStatusMessage(
        "Demo mode: set NEXT_PUBLIC_AJO_CONTRACT_ID after deploying contracts/ajo-circle to Testnet."
      );
      return;
    }

    setContributing(true);
    setStatusMessage(null);
    try {
      const unsignedXdr = await client.buildContributeTx(
        circle.id,
        wallet.address
      );
      const signedXdr = await signTransactionXdr(unsignedXdr, wallet.mode);
      setStatusMessage(
        `Signed XDR ready (${signedXdr.slice(0, 18)}…) — submit via Soroban RPC.`
      );
    } catch (e) {
      setStatusMessage(
        e instanceof Error ? e.message : "Could not build contribution tx."
      );
    } finally {
      setContributing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Stellar Soroban + WhatsApp AI Treasurer
          </p>
          <p className="text-sm text-stone-600">
            Zero-trust rotating savings with automatic collateral protection.
          </p>
        </div>
        <WalletConnectButton
          wallet={wallet}
          onConnect={setWallet}
          onDisconnect={() => setWallet(null)}
        />
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {statusMessage}
        </div>
      )}

      <CircleOverviewCard
        circle={circle}
        onContribute={handleContribute}
        contributing={contributing}
        isLiveOnChain={isLiveOnChain}
      />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <PayoutQueue rows={rows} currentRound={circle.currentRound} />
        <ReceiptFeed items={DEMO_RECEIPTS} />
      </div>
    </div>
  );
}
