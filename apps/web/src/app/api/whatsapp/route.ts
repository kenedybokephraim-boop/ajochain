import { NextRequest, NextResponse } from "next/server";
import { handleTreasurerMessage } from "@/lib/treasurer";

interface WhapiMessage {
  from_me?: boolean;
  type?: string;
  chat_id?: string;
  from?: string;
  text?: {
    body?: string;
  };
}

interface WhapiWebhookPayload {
  messages?: WhapiMessage[];
}

const WHAPI_TEXT_URL = "https://gate.whapi.cloud/messages/text";

async function sendWhapiText(to: string, body: string): Promise<void> {
  const token = process.env.WHAPI_API_TOKEN;
  if (!token) {
    console.warn("WHAPI_API_TOKEN is not configured; skipping Whapi reply.");
    return;
  }

  const res = await fetch(WHAPI_TEXT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ to, body }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`Whapi send failed (${res.status}): ${errText}`);
  }
}

/**
 * Whapi.Cloud WhatsApp Webhook
 * Point your Whapi.Cloud channel webhook URL to:
 *   POST https://<your-vercel-domain>/api/whatsapp
 */
export async function POST(req: NextRequest) {
  try {
    const payload = (await req.json().catch(() => null)) as WhapiWebhookPayload | null;
    const messages = payload?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    for (const msg of messages) {
      if (!msg || msg.from_me === true || msg.type !== "text") {
        continue;
      }

      const chatId = msg.chat_id?.trim();
      const body = msg.text?.body?.trim();

      if (!chatId || !body) {
        continue;
      }

      const replyText = await handleTreasurerMessage({
        fromPhone: msg.from ?? chatId,
        body,
      });

      if (!replyText || !replyText.trim()) {
        continue;
      }

      await sendWhapiText(chatId, replyText);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error("Whapi webhook error:", err);
    return NextResponse.json({ ok: true }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "AjoChain WhatsApp AI Treasurer",
    provider: "Whapi.Cloud",
    method: "POST (Whapi.Cloud JSON webhook)",
  });
}
