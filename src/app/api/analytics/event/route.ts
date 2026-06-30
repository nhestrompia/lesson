import { validAnalyticsPayload } from "@/lib/analytics";
import { jsonError } from "@/lib/api";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { verifyPrivyRequest } from "@/lib/privy/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!validAnalyticsPayload(body)) {
      return jsonError("Invalid analytics payload", 400);
    }

    let privyUserId: string | null = null;

    try {
      const verified = await verifyPrivyRequest(request);
      privyUserId = verified.userId;
    } catch {
      privyUserId = null;
    }

    const supabase = createServiceSupabaseClient();
    const { error } = await supabase.from("analytics_events").insert({
      session_id: body.sessionId,
      privy_user_id: privyUserId,
      step: body.step,
      event_name: body.eventName,
      metadata: body.metadata ?? {}
    });

    if (error) {
      throw error;
    }

    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to record analytics", 400);
  }
}
