"use client";

import { useEffect, useState } from "react";
import { formatTokenAmount, type Circle } from "@ajochain/sdk";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { CircleOverviewCard } from "@/components/CircleOverviewCard";
import { PayoutQueue, type QueueMemberRow } from "@/components/PayoutQueue";
import { ReceiptFeed, type ReceiptItem } from "@/components/ReceiptFeed";
import {
  INITIAL_LIVE_RECEIPTS,
  getAjoClient,
  loadStoredReceipts,
  prependStoredReceipt,
  signTransactionXdr,
  submitSignedXdr,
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

export default function DashboardPage() {
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [circle, setCircle] = useState<Circle>(DEMO_CIRCLE);
  const [rows, setRows] = useState<QueueMemberRow[]>(DEMO_ROWS);
  const [receipts, setReceipts] = useState<ReceiptItem[]>(INITIAL_LIVE_RECEIPTS);
  const [isLiveOnChain, setIsLiveOnChain] = useState(false);
  const [contributing, setContributing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setReceipts(loadStoredReceipts());
  }, []);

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
      setStatusMessage(`Waiting for ${wallet.label} signature…`);
      const signedXdr = await signTransactionXdr(unsignedXdr, wallet.mode);
      setStatusMessage("Submitting contribution to Stellar Testnet…");
      const receipt = await submitSignedXdr(client, signedXdr);
      const updated = prependStoredReceipt({
        txHash: receipt.txHash,
        label: `Round ${circle.currentRound} Contribution`,
        actor: wallet.address,
        amount: `${formatTokenAmount(circle.contributionAmount)} USDC`,
        timestamp: "Just now",
      });
      setReceipts(updated);
      setStatusMessage(
        `Contribution confirmed! Tx: ${receipt.txHash} (${receipt.explorerUrl})`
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
        <ReceiptFeed items={receipts} />
      </div>
    </div>
  );
}
