"use client";

import { useState } from "react";
import { ExternalLink, MessageCircle, Copy, Check } from "lucide-react";
import { getStellarExpertTxUrl, shortenAddress } from "@ajochain/sdk";

export interface ReceiptItem {
  txHash: string;
  label: string;
  actor: string;
  amount: string;
  timestamp: string;
}

export function ReceiptFeed({ items }: { items: ReceiptItem[] }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleCopy(key: string, address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard errors in unsupported contexts
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-stone-900">
          On-Chain Receipts
        </h2>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <MessageCircle className="h-3.5 w-3.5" />
          Synced with WhatsApp Bot
        </span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {items.map((item) => {
          const isCopied = copiedKey === item.txHash;
          return (
            <li
              key={item.txHash}
              className="flex flex-col gap-2.5 rounded-xl border border-stone-100 bg-stone-50/70 px-3.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium text-stone-900">
                  {item.label} ·{" "}
                  <span className="text-emerald-800">{item.amount}</span>
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                  <span className="font-mono">
                    {shortenAddress(item.actor, 5)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.txHash, item.actor)}
                    className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-200/70"
                    title="Copy Stellar address"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-700" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                  <span>· {item.timestamp}</span>
                </div>
              </div>

              <a
                href={getStellarExpertTxUrl(item.txHash, "testnet")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 self-start items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 sm:self-center"
              >
                Stellar Expert
                <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
