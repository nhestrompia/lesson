"use client";

import { create } from "zustand";
import {
  createSwapPreview,
  DEFAULT_SEND_AMOUNT,
  DEMO_ETH_BALANCE,
  DEMO_LEARN_BALANCE,
  type BalanceState,
  type ExplorerTransaction,
  type FaucetStatus,
  type SendFormState,
  type SwapPreview,
  type SwapStatus,
  type TransactionStatus,
  validateSendForm
} from "@/lib/mission";
import { publicEnv } from "@/lib/env";

type MissionState = {
  currentStep: number;
  completedSteps: number[];
  walletAddress: string | null;
  balances: BalanceState;
  faucetStatus: FaucetStatus;
  faucetError: string | null;
  sendForm: SendFormState;
  sendError: string | null;
  txHash: `0x${string}` | null;
  transactionStatus: TransactionStatus;
  explorerTransaction: ExplorerTransaction | null;
  swapStatus: SwapStatus;
  swapPreview: SwapPreview;
  activeTour: string | null;
  explanationReplays: Record<string, number>;
  sessionId: string;
  setWalletAddress: (address: string | null) => void;
  setBalances: (balances: Partial<BalanceState>) => void;
  setFaucetStatus: (status: FaucetStatus, error?: string | null) => void;
  setSendField: (field: keyof SendFormState, value: string) => void;
  validateSend: () => boolean;
  setTransaction: (status: TransactionStatus, txHash?: `0x${string}` | null) => void;
  setExplorerTransaction: (transaction: ExplorerTransaction | null) => void;
  previewSwap: () => void;
  completeSwap: () => void;
  setActiveTour: (tourId: string | null) => void;
  replayExplanation: (tourId: string) => void;
  completeStep: (step?: number) => void;
  goToStep: (step: number) => void;
  resetMission: () => void;
};

const initialState = {
  currentStep: 0,
  completedSteps: [],
  walletAddress: null,
  balances: { eth: "0", learn: "0" },
  faucetStatus: "idle" as FaucetStatus,
  faucetError: null,
  sendForm: {
    recipient: publicEnv.aliceAddress,
    token: "LEARN" as const,
    amount: DEFAULT_SEND_AMOUNT
  },
  sendError: null,
  txHash: null,
  transactionStatus: "idle" as TransactionStatus,
  explorerTransaction: null,
  swapStatus: "idle" as SwapStatus,
  swapPreview: createSwapPreview(DEFAULT_SEND_AMOUNT),
  activeTour: null,
  explanationReplays: {},
  sessionId:
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `session-${Date.now()}`
};

export const useMissionStore = create<MissionState>((set, get) => ({
  ...initialState,
  setWalletAddress: (address) => set({ walletAddress: address }),
  setBalances: (balances) =>
    set((state) => ({
      balances: {
        ...state.balances,
        ...balances
      }
    })),
  setFaucetStatus: (status, error = null) =>
    set({
      faucetStatus: status,
      faucetError: error,
      balances:
        status === "funded"
          ? {
              eth: DEMO_ETH_BALANCE,
              learn: DEMO_LEARN_BALANCE
            }
          : get().balances
    }),
  setSendField: (field, value) =>
    set((state) => ({
      sendForm: {
        ...state.sendForm,
        [field]: value
      },
      sendError: null
    })),
  validateSend: () => {
    const error = validateSendForm(get().sendForm);
    set({ sendError: error });
    return error === null;
  },
  setTransaction: (status, txHash) =>
    set({
      transactionStatus: status,
      txHash: txHash === undefined ? get().txHash : txHash
    }),
  setExplorerTransaction: (transaction) =>
    set({
      explorerTransaction: transaction
    }),
  previewSwap: () =>
    set((state) => ({
      swapStatus: "preview",
      swapPreview: createSwapPreview(state.sendForm.amount)
    })),
  completeSwap: () =>
    set({
      swapStatus: "complete",
      balances: {
        eth: "0.004",
        learn: "50"
      }
    }),
  setActiveTour: (tourId) => set({ activeTour: tourId }),
  replayExplanation: (tourId) =>
    set((state) => ({
      explanationReplays: {
        ...state.explanationReplays,
        [tourId]: (state.explanationReplays[tourId] ?? 0) + 1
      }
    })),
  completeStep: (step = get().currentStep) =>
    set((state) => {
      const completedSteps = state.completedSteps.includes(step)
        ? state.completedSteps
        : [...state.completedSteps, step].sort((a, b) => a - b);

      return {
        completedSteps,
        currentStep: Math.min(Math.max(state.currentStep, step + 1), 7)
      };
    }),
  goToStep: (step) =>
    set({
      currentStep: Math.min(Math.max(step, 0), 7)
    }),
  resetMission: () =>
    set({
      ...initialState,
      sessionId:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `session-${Date.now()}`
    })
}));
