import { isAddress } from "viem";

export const missionSteps = [
  "Create wallet",
  "Receive assets",
  "Understand blockchain",
  "Send tokens",
  "Transaction pending",
  "Explorer",
  "Token swap",
  "Complete"
] as const;

export type MissionStep = (typeof missionSteps)[number];

export type FaucetStatus = "idle" | "funding" | "funded" | "failed";
export type TransactionStatus = "idle" | "signing" | "pending" | "confirmed" | "failed";
export type SwapStatus = "idle" | "preview" | "complete";

export type ExplorerTransaction = {
  hash: `0x${string}`;
  status: "success" | "reverted" | "pending";
  from: `0x${string}`;
  to: `0x${string}` | null;
  blockNumber: string | null;
  gasUsed: string | null;
  timestamp: string | null;
};

export type BalanceState = {
  eth: string;
  learn: string;
};

export type SendFormState = {
  recipient: string;
  token: "LEARN";
  amount: string;
};

export type SwapPreview = {
  inputAmount: string;
  outputAmount: string;
  rate: string;
  slippage: string;
  priceImpact: string;
};

export const DEFAULT_SEND_AMOUNT = "25";
export const DEMO_LEARN_BALANCE = "100";
export const DEMO_ETH_BALANCE = "0.002";

export function shortAddress(address?: string | null) {
  if (!address) {
    return "Not connected";
  }

  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function validateSendForm(form: SendFormState) {
  const amount = Number(form.amount);

  if (!isAddress(form.recipient)) {
    return "Paste Alice's full wallet address.";
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return "Enter a token amount greater than zero.";
  }

  if (amount !== 25) {
    return "This mission sends exactly 25 LEARN.";
  }

  return null;
}

export function createSwapPreview(inputAmount: string): SwapPreview {
  const input = Number(inputAmount);
  const safeInput = Number.isFinite(input) && input > 0 ? input : 25;
  const output = safeInput * 0.00008;

  return {
    inputAmount: safeInput.toFixed(0),
    outputAmount: output.toFixed(5),
    rate: "1 LEARN = 0.00008 ETH",
    slippage: "0.5%",
    priceImpact: "0.02%"
  };
}

export function normalizeMissionStep(value: unknown) {
  if (typeof value !== "number") {
    return 0;
  }

  return Math.min(Math.max(Math.trunc(value), 0), missionSteps.length - 1);
}
