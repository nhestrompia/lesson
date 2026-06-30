import {
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  parseEther,
  parseUnits
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { erc20Abi, faucetAbi } from "@/lib/abis";
import { publicEnv, serverEnv } from "@/lib/env";
import type { ExplorerTransaction } from "@/lib/mission";

export function getPublicClient() {
  return createPublicClient({
    chain: sepolia,
    transport: http(serverEnv.sepoliaRpcUrl || undefined)
  });
}

export function getAdminWalletClient() {
  if (!serverEnv.faucetAdminPrivateKey) {
    throw new Error("Missing FAUCET_ADMIN_PRIVATE_KEY");
  }

  return createWalletClient({
    account: privateKeyToAccount(serverEnv.faucetAdminPrivateKey),
    chain: sepolia,
    transport: http(serverEnv.sepoliaRpcUrl || undefined)
  });
}

export async function getWalletBalances(address: `0x${string}`) {
  const client = getPublicClient();
  const [ethBalance, learnBalance] = await Promise.all([
    client.getBalance({ address }),
    publicEnv.learnTokenAddress
      ? client.readContract({
          address: publicEnv.learnTokenAddress,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [address]
        })
      : Promise.resolve(0n)
  ]);

  return {
    eth: Number(formatEther(ethBalance)).toFixed(4),
    learn: Number(learnBalance / 10n ** 18n).toString()
  };
}

export async function sendFaucetClaim(recipient: `0x${string}`) {
  if (!publicEnv.faucetAddress) {
    throw new Error("Missing NEXT_PUBLIC_FAUCET_ADDRESS");
  }

  const wallet = getAdminWalletClient();
  const hash = await wallet.writeContract({
    address: publicEnv.faucetAddress,
    abi: faucetAbi,
    functionName: "claim",
    args: [recipient]
  });

  return { ethTxHash: hash, learnTxHash: hash };
}

export async function mintDemoAmounts(recipient: `0x${string}`) {
  const wallet = getAdminWalletClient();

  if (!publicEnv.learnTokenAddress) {
    throw new Error("Missing NEXT_PUBLIC_LEARN_TOKEN_ADDRESS");
  }

  const [ethTxHash, learnTxHash] = await Promise.all([
    wallet.sendTransaction({
      to: recipient,
      value: parseEther(serverEnv.faucetEthAmount)
    }),
    wallet.writeContract({
      address: publicEnv.learnTokenAddress,
      abi: erc20Abi,
      functionName: "transfer",
      args: [recipient, parseUnits(serverEnv.faucetLearnAmount, 18)]
    })
  ]);

  return { ethTxHash, learnTxHash };
}

export async function getExplorerTransaction(hash: `0x${string}`): Promise<ExplorerTransaction> {
  const client = getPublicClient();
  const [transaction, receipt] = await Promise.all([
    client.getTransaction({ hash }),
    client.getTransactionReceipt({ hash }).catch(() => null)
  ]);

  let timestamp: string | null = null;

  if (receipt?.blockNumber) {
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    timestamp = new Date(Number(block.timestamp) * 1000).toISOString();
  }

  return {
    hash,
    status: receipt ? (receipt.status === "success" ? "success" : "reverted") : "pending",
    from: transaction.from,
    to: transaction.to,
    blockNumber: receipt?.blockNumber?.toString() ?? null,
    gasUsed: receipt?.gasUsed?.toString() ?? null,
    timestamp
  };
}
