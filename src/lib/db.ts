import type { SupabaseClient } from "@supabase/supabase-js";

export async function upsertProfile(
  supabase: SupabaseClient,
  privyUserId: string,
  walletAddress: string
) {
  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        privy_user_id: privyUserId,
        wallet_address: walletAddress.toLowerCase()
      },
      { onConflict: "privy_user_id" }
    )
    .select("id")
    .single();

  if (error) {
    throw error;
  }

  return data as { id: string };
}

export async function hasRecentFaucetClaim(
  supabase: SupabaseClient,
  profileId: string,
  walletAddress: string
) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("faucet_claims")
    .select("id,status,eth_tx_hash,learn_tx_hash,created_at")
    .eq("profile_id", profileId)
    .eq("wallet_address", walletAddress.toLowerCase())
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    throw error;
  }

  return data?.[0] ?? null;
}
