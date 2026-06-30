import { isAddress } from "viem";
import { jsonError, requireAddress } from "@/lib/api";
import { getWalletBalances, mintDemoAmounts, sendFaucetClaim } from "@/lib/chain";
import { publicEnv } from "@/lib/env";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { hasRecentFaucetClaim, upsertProfile } from "@/lib/db";
import { verifyPrivyRequest } from "@/lib/privy/server";

const zeroAddress = "0x0000000000000000000000000000000000000000";

export async function POST(request: Request) {
  try {
    const { userId } = await verifyPrivyRequest(request);
    const body = (await request.json()) as { walletAddress?: string };
    const walletAddress = requireAddress(body.walletAddress);

    const supabase = createServiceSupabaseClient();
    const profile = await upsertProfile(supabase, userId, walletAddress);
    const recentClaim = await hasRecentFaucetClaim(supabase, profile.id, walletAddress);

    if (recentClaim?.status === "confirmed") {
      return Response.json({
        status: "already_claimed",
        ethTxHash: recentClaim.eth_tx_hash,
        learnTxHash: recentClaim.learn_tx_hash,
        balances: {
          eth: "0.002",
          learn: "100"
        }
      });
    }

    const isContractFaucet =
      publicEnv.faucetAddress &&
      isAddress(publicEnv.faucetAddress) &&
      publicEnv.faucetAddress !== zeroAddress;

    const result = isContractFaucet
      ? await sendFaucetClaim(walletAddress)
      : await mintDemoAmounts(walletAddress);

    const { error } = await supabase.from("faucet_claims").insert({
      profile_id: profile.id,
      wallet_address: walletAddress.toLowerCase(),
      eth_tx_hash: result.ethTxHash,
      learn_tx_hash: result.learnTxHash,
      status: "confirmed"
    });

    if (error) {
      throw error;
    }

    const balances = await getWalletBalances(walletAddress).catch(() => ({
      eth: "0.002",
      learn: "100"
    }));

    return Response.json({
      status: "confirmed",
      ...result,
      balances
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to claim faucet funds", 400);
  }
}
