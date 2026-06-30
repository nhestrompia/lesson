import { isAddress } from "viem";

export const publicEnv = {
  privyAppId: process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "",
  sepoliaChainId: Number(process.env.NEXT_PUBLIC_SEPOLIA_CHAIN_ID ?? 11155111),
  learnTokenAddress: process.env.NEXT_PUBLIC_LEARN_TOKEN_ADDRESS as `0x${string}` | undefined,
  faucetAddress: process.env.NEXT_PUBLIC_FAUCET_ADDRESS as `0x${string}` | undefined,
  aliceAddress: (process.env.NEXT_PUBLIC_ALICE_ADDRESS ??
    "0x1111111111111111111111111111111111111111") as `0x${string}`
};

export const serverEnv = {
  privyAppSecret: process.env.PRIVY_APP_SECRET ?? "",
  sepoliaRpcUrl: process.env.SEPOLIA_RPC_URL ?? "",
  faucetAdminPrivateKey: process.env.FAUCET_ADMIN_PRIVATE_KEY as `0x${string}` | undefined,
  faucetEthAmount: process.env.FAUCET_ETH_AMOUNT ?? "0.002",
  faucetLearnAmount: process.env.FAUCET_LEARN_AMOUNT ?? "100",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""
};

export function assertPublicConfig() {
  if (!publicEnv.privyAppId) {
    return "Set NEXT_PUBLIC_PRIVY_APP_ID to enable Privy login.";
  }

  if (!isAddress(publicEnv.aliceAddress)) {
    return "Set NEXT_PUBLIC_ALICE_ADDRESS to a valid demo wallet.";
  }

  return null;
}

export function missingServerConfig(keys: Array<keyof typeof serverEnv>) {
  return keys.filter((key) => !serverEnv[key]);
}
