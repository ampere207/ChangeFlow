import { aiEnabled } from "@/lib/ai/client";

/** GET /api/ai/status → { enabled } (spec §2). */
export function GET() {
  return Response.json({ enabled: aiEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
