"use client";

import { CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { shortenAddress } from "@ajochain/sdk";

export interface QueueMemberRow {
  address: string;
  turn: number;
  paidCurrentRound: boolean;
  receivedPayout: boolean;
  missedRounds: number;
}

export function PayoutQueue({
  rows,
  currentRound,
}: {
  rows: QueueMemberRow[];
  currentRound: number;
}) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-stone-900">
          Payout Rotation Queue
        </h2>
        <span className="text-xs text-stone-500">
          Round {currentRound} active
        </span>
      </div>

      <ul className="mt-4 divide-y divide-stone-100">
        {rows.map((row) => {
          const isCurrentTurn = row.turn === currentRound;
          return (
            <li
              key={row.address}
              className="flex items-center justify-between py-3 text-sm"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrentTurn
                      ? "bg-emerald-700 text-white"
                      : "bg-stone-100 text-stone-700"
                  }`}
                >
                  #{row.turn}
                </span>
                <div>
                  <p className="font-mono text-xs font-semibold text-stone-900 sm:text-sm">
                    {shortenAddress(row.address, 6)}
                  </p>
                  <p className="text-xs text-stone-500">
                    {row.receivedPayout
                      ? "Payout received"
                      : isCurrentTurn
                        ? "Receiving this round's pot"
                        : `Scheduled for Round ${row.turn}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {row.missedRounds > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                    <AlertTriangle className="h-3 w-3" />
                    Slashed ×{row.missedRounds}
                  </span>
                )}
                {row.paidCurrentRound ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Paid
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                    <Clock className="h-3.5 w-3.5" />
                    Pending
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
