"use client";

import { ExternalLink, MessageCircle } from "lucide-react";
import { getStellarExpertTxUrl, shortenAddress } from "@ajochain/sdk";

export interface ReceiptItem {
  txHash: string;
  label: string;
  actor: string;
  amount: string;
  timestamp: string;
}

export function ReceiptFeed({ items }: { items: ReceiptItem[] }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-stone-900">
          On-Chain Receipts
        </h2>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <MessageCircle className="h-3.5 w-3.5" />
          Synced with WhatsApp Bot
        </span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {items.map((item) => (
          <li
            key={item.txHash}
            className="flex items-center justify-between rounded-xl border border-stone-100 bg-stone-50/70 px-3.5 py-2.5 text-sm"
          >
            <div>
              <p className="font-medium text-stone-900">
                {item.label} · <span className="text-emerald-800">{item.amount}</span>
              </p>
              <p className="text-xs text-stone-500">
                {shortenAddress(item.actor, 5)} · {item.timestamp}
              </p>
            </div>

            <a
              href={getStellarExpertTxUrl(item.txHash, "testnet")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              Stellar Expert
              <ExternalLink className="h-3 w-3" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
