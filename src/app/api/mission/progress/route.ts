import { normalizeMissionStep } from "@/lib/mission";
import { jsonError, requireAddress } from "@/lib/api";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { upsertProfile } from "@/lib/db";
import { verifyPrivyRequest } from "@/lib/privy/server";

export async function POST(request: Request) {
  try {
    const { userId } = await verifyPrivyRequest(request);
    const body = (await request.json()) as {
      walletAddress?: string;
      currentStep?: number;
      completedSteps?: number[];
    };
    const walletAddress = requireAddress(body.walletAddress);
    const currentStep = normalizeMissionStep(body.currentStep);
    const completedSteps = Array.isArray(body.completedSteps)
      ? body.completedSteps.map(normalizeMissionStep)
      : [];

    const supabase = createServiceSupabaseClient();
    const profile = await upsertProfile(supabase, userId, walletAddress);
    const completedAt = currentStep >= 7 ? new Date().toISOString() : null;

    const { error } = await supabase.from("mission_progress").upsert(
      {
        profile_id: profile.id,
        current_step: currentStep,
        completed_steps: completedSteps,
        completed_at: completedAt
      },
      { onConflict: "profile_id" }
    );

    if (error) {
      throw error;
    }

    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to save mission progress", 400);
  }
}
