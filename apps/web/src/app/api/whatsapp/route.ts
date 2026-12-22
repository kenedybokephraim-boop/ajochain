import { NextRequest, NextResponse } from "next/server";
import { handleTreasurerMessage } from "@/lib/treasurer";

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Twilio WhatsApp Sandbox Webhook
 * Point your Twilio Sandbox "When a message comes in" URL to:
 *   POST https://<your-vercel-domain>/api/whatsapp
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const fromPhone = String(formData.get("From") ?? "");
    const body = String(formData.get("Body") ?? "").trim();

    if (!body) {
      return new NextResponse(
        `<?xml version="1.0" encoding="UTF-8"?><Response><Message>Send "status" to check your Ajo circle.</Message></Response>`,
        { status: 200, headers: { "Content-Type": "text/xml" } }
      );
    }

    const reply = await handleTreasurerMessage({ fromPhone, body });

    const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(reply)}</Message></Response>`;
    return new NextResponse(twiml, {
      status: 200,
      headers: { "Content-Type": "text/xml" },
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Treasurer temporarily unavailable.";
    const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>Error: ${escapeXml(msg)}</Message></Response>`;
    return new NextResponse(twiml, {
      status: 200,
      headers: { "Content-Type": "text/xml" },
    });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "AjoChain WhatsApp AI Treasurer",
    method: "POST (Twilio form-urlencoded webhook)",
  });
}
