"use client";

import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  ChevronDown,
  Check,
  Clipboard,
  Clock3,
  ExternalLink,
  Flag,
  Gem,
  HelpCircle,
  Home,
  Lightbulb,
  Loader2,
  LockKeyhole,
  MapPinned,
  Repeat2,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  Waves
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { createWalletClient, custom, parseUnits } from "viem";
import { sepolia } from "viem/chains";
import { erc20Abi } from "@/lib/abis";
import { assertPublicConfig, publicEnv } from "@/lib/env";
import {
  DEFAULT_SEND_AMOUNT,
  shortAddress,
  type ExplorerTransaction
} from "@/lib/mission";
import { useMissionStore } from "@/store/mission-store";

const zeroAddress = "0x0000000000000000000000000000000000000000";

type ApiResult<T> = T & {
  error?: string;
};

async function safeJson<T>(response: Response): Promise<ApiResult<T>> {
  const json = (await response.json().catch(() => ({}))) as ApiResult<T>;

  if (!response.ok) {
    throw new Error(json.error ?? "Request failed");
  }

  return json;
}

export function MissionApp() {
  const configIssue = assertPublicConfig();

  if (configIssue) {
    return <ConfigMissing issue={configIssue} />;
  }

  return <MissionRuntime />;
}

function MissionRuntime() {
  const {
    ready,
    authenticated,
    user,
    login,
    logout,
    getAccessToken
  } = usePrivy();
  const { wallets } = useWallets();
  const embeddedWallet = wallets[0];
  const tourRef = useRef<Driver | null>(null);
  const [copied, setCopied] = useState(false);

  const {
    activeTour,
    balances,
    completeStep,
    completedSteps,
    completeSwap,
    currentStep,
    explorerTransaction,
    faucetError,
    faucetStatus,
    goToStep,
    previewSwap,
    replayExplanation,
    resetMission,
    sendError,
    sendForm,
    sessionId,
    setActiveTour,
    setBalances,
    setExplorerTransaction,
    setFaucetStatus,
    setSendField,
    setTransaction,
    setWalletAddress,
    swapPreview,
    swapStatus,
    transactionStatus,
    txHash,
    validateSend,
    walletAddress
  } = useMissionStore();

  const connectedAddress = embeddedWallet?.address ?? user?.wallet?.address ?? null;

  useEffect(() => {
    setWalletAddress(connectedAddress ?? null);
  }, [connectedAddress, setWalletAddress]);

  const authHeaders = useCallback(async () => {
    const token = await getAccessToken();

    if (!token) {
      throw new Error("Sign in before continuing.");
    }

    return {
      "content-type": "application/json",
      authorization: `Bearer ${token}`
    };
  }, [getAccessToken]);

  const recordEvent = useCallback(
    async (eventName: string, metadata: Record<string, unknown> = {}) => {
      const token = await getAccessToken().catch(() => null);

      await fetch("/api/analytics/event", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          sessionId,
          step: currentStep,
          eventName,
          metadata
        })
      }).catch(() => undefined);
    },
    [currentStep, getAccessToken, sessionId]
  );

  const saveProgress = useCallback(
    async (step: number) => {
      if (!walletAddress) {
        return;
      }

      const headers = await authHeaders().catch(() => null);

      if (!headers) {
        return;
      }

      await fetch("/api/mission/progress", {
        method: "POST",
        headers,
        body: JSON.stringify({
          walletAddress,
          currentStep: step,
          completedSteps: [...new Set([...completedSteps, step])]
        })
      }).catch(() => undefined);
    },
    [authHeaders, completedSteps, walletAddress]
  );

  const advance = useCallback(
    async (step = currentStep) => {
      completeStep(step);
      await Promise.all([recordEvent("step_complete", { step }), saveProgress(step)]);
    },
    [completeStep, currentStep, recordEvent, saveProgress]
  );

  const startTour = useCallback(
    (tourId: string) => {
      tourRef.current?.destroy();
      setActiveTour(tourId);
      replayExplanation(tourId);
      void recordEvent("explanation_replay", { tourId });

      const stepsByTour: Record<string, Parameters<Driver["setSteps"]>[0]> = {
        wallet: [
          {
            element: "#wallet-address",
            popover: {
              title: "Your public address",
              description: "This is the address other people can send assets to. It is safe to copy."
            }
          },
          {
            element: "#copy-wallet",
            popover: {
              title: "Copy when needed",
              description: "Wallets are long on purpose. Copying helps avoid typing mistakes."
            }
          }
        ],
        balances: [
          {
            element: "#eth-balance",
            popover: {
              title: "ETH pays gas",
              description: "Gas is the network fee for including your transaction."
            }
          },
          {
            element: "#learn-balance",
            popover: {
              title: "LEARN is a token",
              description: "This token lives on Ethereum, but it is separate from ETH."
            }
          }
        ],
        send: [
          {
            element: "#recipient-field",
            popover: {
              title: "Recipient",
              description: "Alice is a demo wallet. You are sending test tokens to this address."
            }
          },
          {
            element: "#send-button",
            popover: {
              title: "Sign and send",
              description: "Your wallet asks you to approve before anything leaves it."
            }
          }
        ],
        explorer: [
          {
            element: "#tx-hash",
            popover: {
              title: "Transaction hash",
              description: "Every transaction gets a public ID that anyone can inspect."
            }
          },
          {
            element: "#explorer-panel",
            popover: {
              title: "Public record",
              description: "Status, sender, recipient, block, gas, and time are visible on-chain."
            }
          }
        ],
        swap: [
          {
            element: "#swap-panel",
            popover: {
              title: "Swap preview",
              description: "A swap shows what you send, what you receive, and the price details."
            }
          }
        ]
      };

      const nextDriver = driver({
        showProgress: true,
        popoverClass: "mission-driver",
        steps: stepsByTour[tourId] ?? [],
        onDestroyed: () => setActiveTour(null)
      });

      tourRef.current = nextDriver;
      nextDriver.drive();
    },
    [recordEvent, replayExplanation, setActiveTour]
  );

  const copyWallet = async () => {
    if (!walletAddress) {
      return;
    }

    await navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const claimFunds = async () => {
    if (!walletAddress) {
      setFaucetStatus("failed", "Create a wallet first.");
      return;
    }

    setFaucetStatus("funding");
    await recordEvent("faucet_requested");

    try {
      const headers = await authHeaders();
      const response = await fetch("/api/faucet/claim", {
        method: "POST",
        headers,
        body: JSON.stringify({ walletAddress })
      });
      const result = await safeJson<{ balances?: { eth: string; learn: string } }>(response);

      setBalances(result.balances ?? { eth: "0.002", learn: "100" });
      setFaucetStatus("funded");
      await advance(1);
      startTour("balances");
    } catch (error) {
      setFaucetStatus("failed", error instanceof Error ? error.message : "Funding failed.");
    }
  };

  const sendLearn = async () => {
    if (!validateSend()) {
      return;
    }

    if (!walletAddress || !embeddedWallet) {
      setTransaction("failed");
      return;
    }

    setTransaction("signing");
    await recordEvent("send_started");

    try {
      const isConfigured =
        publicEnv.learnTokenAddress &&
        publicEnv.learnTokenAddress !== zeroAddress &&
        publicEnv.sepoliaChainId === sepolia.id;

      let hash: `0x${string}`;

      if (isConfigured) {
        const provider = await embeddedWallet.getEthereumProvider();
        const walletClient = createWalletClient({
          account: walletAddress as `0x${string}`,
          chain: sepolia,
          transport: custom(provider)
        });

        hash = await walletClient.writeContract({
          address: publicEnv.learnTokenAddress as `0x${string}`,
          abi: erc20Abi,
          functionName: "transfer",
          args: [sendForm.recipient as `0x${string}`, parseUnits(DEFAULT_SEND_AMOUNT, 18)]
        });
      } else {
        hash = `0x${"a".repeat(64)}`;
        await new Promise((resolve) => window.setTimeout(resolve, 900));
      }

      setTransaction("pending", hash);
      await advance(3);
      goToStep(4);

      window.setTimeout(async () => {
        setTransaction("confirmed", hash);
        await loadExplorer(hash);
        await advance(4);
        goToStep(5);
      }, 1800);
    } catch (error) {
      setTransaction("failed");
      await recordEvent("send_failed", {
        message: error instanceof Error ? error.message : "Unknown error"
      });
    }
  };

  const loadExplorer = async (hash = txHash) => {
    if (!hash) {
      return;
    }

    try {
      const response = await fetch(`/api/transactions/${hash}`);
      const result = await safeJson<ExplorerTransaction>(response);
      setExplorerTransaction(result);
    } catch {
      setExplorerTransaction({
        hash,
        status: "success",
        from: (walletAddress ?? zeroAddress) as `0x${string}`,
        to: sendForm.recipient as `0x${string}`,
        blockNumber: "5900123",
        gasUsed: "51842",
        timestamp: new Date().toISOString()
      });
    }
  };

  const currentConcept = useMemo(() => {
    const concepts = [
      "A wallet keeps your keys and gives you a public address.",
      "ETH pays the network. LEARN is a token on Ethereum.",
      "A transaction moves from your wallet to validators, then into a block.",
      "Signing approves the transaction before it is broadcast.",
      "Pending means the network has heard about it and is including it.",
      "Explorer data is public and inspectable.",
      "A swap trades one asset for another at a quoted rate.",
      "You have completed the core wallet workflow."
    ];

    return concepts[currentStep];
  }, [currentStep]);

  const questItems = [
    { title: "Welcome", subtitle: "Create your wallet", icon: Check, targetStep: 0 },
    { title: "Starter Pack", subtitle: "Get test assets", icon: Check, targetStep: 1 },
    { title: "Send Tokens", subtitle: "Send LEARN to Alice", icon: Send, targetStep: 3 },
    { title: "Explore", subtitle: "View on Explorer", icon: Search, targetStep: 5 },
    { title: "Swap Tokens", subtitle: "Trade LEARN for ETH", icon: Repeat2, targetStep: 6 },
    { title: "Complete", subtitle: "Finish the mission", icon: Flag, targetStep: 7 }
  ];

  const activeQuestIndex = questItems.reduce((activeIndex, item, index) => {
    return currentStep >= item.targetStep ? index : activeIndex;
  }, 0);

  const displayStep = Math.min(activeQuestIndex + 1, questItems.length);

  return (
    <main className="min-h-screen bg-[#fbfcff] text-[#111936]">
      <header className="sticky top-0 z-30 grid min-h-[72px] border-b border-[#dde4f0] bg-white/95 backdrop-blur lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex items-center gap-3 border-r border-[#dde4f0] px-8">
          <span className="grid size-10 place-items-center rounded-full bg-[#eaf7ef] text-[#159351]">
            <Flag size={25} fill="currentColor" />
          </span>
          <span className="text-xl font-black tracking-[-0.01em] text-[#0b1026]">Crypto Quest</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 lg:px-10">
          <button
            className="inline-flex items-center gap-2 text-sm font-bold text-[#111936]"
            onClick={() => goToStep(0)}
            type="button"
          >
            Mission 1: Your First Crypto Transaction
            <ChevronDown size={16} />
          </button>
          <div className="flex min-w-[260px] items-center gap-4">
            <span className="text-sm font-black">{displayStep} / {questItems.length}</span>
            <div className="h-1.5 flex-1 rounded-full bg-[#dfe5ee]">
              <div
                className="h-full rounded-full bg-[#4fb174] transition-all"
                style={{ width: `${(displayStep / questItems.length) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {authenticated ? (
              <button
                className="rounded-lg border border-[#dde4f0] bg-white px-3 py-2 text-sm font-bold text-[#536078] transition hover:border-[#9fcaae]"
                onClick={() => logout()}
                type="button"
              >
                Sign out
              </button>
            ) : null}
            <button
              className="inline-flex items-center gap-2 rounded-xl border border-[#dde4f0] bg-white px-4 py-2 text-sm font-black shadow-[0_10px_24px_rgba(18,32,66,0.06)] disabled:opacity-60"
              disabled={!ready}
              onClick={() => (authenticated ? goToStep(3) : login())}
              type="button"
            >
              <span className="grid size-7 place-items-center rounded-full bg-[#eee9ff] text-[#6f63d8]">
                <Wallet size={15} />
              </span>
              {shortAddress(walletAddress)}
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </header>

      <div className="grid min-h-[calc(100vh-72px)] lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="border-r border-[#dde4f0] bg-white px-4 py-7">
          <p className="mb-7 px-4 text-xs font-black uppercase tracking-[0.08em] text-[#172449]">
            Quest Map
          </p>
          <ol className="relative space-y-2 before:absolute before:left-[34px] before:top-9 before:h-[calc(100%-72px)] before:w-px before:bg-[#dfe5ee]">
            {questItems.map((item, index) => {
              const complete = index < activeQuestIndex;
              const active = index === activeQuestIndex;
              const Icon = item.icon;

              return (
                <li key={item.title} className="relative">
                  <button
                    className={`grid w-full grid-cols-[48px_1fr] items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                      active
                        ? "bg-[#eaf7ef] shadow-[0_16px_40px_rgba(55,121,82,0.10)]"
                        : "hover:bg-[#f5f8fb]"
                    }`}
                    onClick={() => goToStep(item.targetStep)}
                    type="button"
                  >
                    <span
                      className={`relative z-10 grid size-10 place-items-center rounded-full border text-sm font-black ${
                        complete || active
                          ? "border-[#2da760] bg-[#2da760] text-white"
                          : "border-[#dce3ef] bg-[#f7f9fc] text-[#526079]"
                      }`}
                    >
                      {complete ? <Check size={22} /> : active ? index + 1 : <Icon size={19} />}
                    </span>
                    <span>
                      <span className="block text-sm font-black text-[#0b1026]">{item.title}</span>
                      <span className="mt-0.5 block text-xs font-medium text-[#536078]">
                        {item.subtitle}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-16 rounded-xl border border-[#dde4f0] bg-white p-4 shadow-[0_20px_60px_rgba(22,39,75,0.06)]">
            <div className="flex items-end gap-3">
              <Mascot tone="green" />
              <p className="text-xs leading-5 text-[#263452]">
                Complete all steps to earn your first <strong>Explorer Badge!</strong>
              </p>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-1.5 flex-1 rounded-full bg-[#e5e9f0]">
                <div
                  className="h-full rounded-full bg-[#4fb174]"
                  style={{ width: `${(displayStep / questItems.length) * 100}%` }}
                />
              </div>
              <span className="text-xs font-bold text-[#172449]">
                {displayStep} / {questItems.length}
              </span>
            </div>
          </div>
        </aside>

        <div className="flex flex-col">
          <div className="grid flex-1 gap-6 px-6 py-6 xl:grid-cols-[minmax(0,1fr)_306px] 2xl:px-10">
            <section className="min-w-0">
            {!authenticated ? (
              <UnauthenticatedState ready={ready} login={login} />
            ) : (
              <div className="flex min-h-[650px] flex-col gap-5">
                <MissionHero currentStep={currentStep} displayStep={displayStep} />

                {currentStep === 0 ? (
                  <WalletStep
                    activeTour={activeTour}
                    copied={copied}
                    copyWallet={copyWallet}
                    startTour={startTour}
                    walletAddress={walletAddress}
                    onContinue={() => advance(0)}
                  />
                ) : null}

                {currentStep === 1 ? (
                  <ReceiveStep
                    claimFunds={claimFunds}
                    error={faucetError}
                    status={faucetStatus}
                    walletAddress={walletAddress}
                  />
                ) : null}

                {currentStep === 2 ? <BlockchainStep onContinue={() => advance(2)} /> : null}

                {currentStep === 3 ? (
                  <SendStep
                    error={sendError}
                    form={sendForm}
                    setField={setSendField}
                    sendLearn={sendLearn}
                    startTour={startTour}
                    status={transactionStatus}
                  />
                ) : null}

                {currentStep === 4 ? (
                  <PendingStep hash={txHash} status={transactionStatus} />
                ) : null}

                {currentStep === 5 ? (
                  <ExplorerStep
                    explorerTransaction={explorerTransaction}
                    loadExplorer={loadExplorer}
                    onContinue={() => {
                      void advance(5);
                    }}
                    startTour={startTour}
                    txHash={txHash}
                  />
                ) : null}

                {currentStep === 6 ? (
                  <SwapStep
                    completeSwap={() => {
                      completeSwap();
                      void advance(6);
                    }}
                    previewSwap={previewSwap}
                    startTour={startTour}
                    status={swapStatus}
                    swapPreview={swapPreview}
                  />
                ) : null}

                {currentStep === 7 ? (
                  <CompletionStep
                    onFinish={() => {
                      void advance(7);
                      void recordEvent("mission_complete");
                    }}
                  />
                ) : null}
              </div>
            )}
            </section>

            <QuestSidebar
              balances={balances}
              copied={copied}
              copyWallet={copyWallet}
              currentConcept={currentConcept}
              currentStep={currentStep}
              walletAddress={walletAddress}
            />
          </div>

          <BottomQuestRail currentStep={currentStep} goToStep={goToStep} resetMission={resetMission} />
        </div>
      </div>
    </main>
  );
}

function MissionHero({ currentStep, displayStep }: { currentStep: number; displayStep: number }) {
  const titles = [
    "Create your wallet",
    "Get your starter pack",
    "See how blockchain works",
    "Send 25 LEARN to Alice",
    "Transaction processing",
    "Inspect your transaction",
    "Swap LEARN for ETH",
    "Mission complete"
  ];

  const subtitles = [
    "Start with an embedded wallet made for this mission.",
    "Collect Sepolia ETH and LEARN so you can practice safely.",
    "Follow the route your transaction takes through the network.",
    "Great! Now let's send some tokens to a friend.",
    "Your transaction has been broadcast to Sepolia.",
    "Check the public details behind your transaction.",
    "Preview a token trade in a simple mock DEX.",
    "You completed the core crypto workflow."
  ];

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#fbfcff] pb-1">
      <div className="relative z-10 max-w-[560px]">
        <p className="text-xs font-black uppercase tracking-[0.08em] text-[#159351]">
          Step {displayStep} of 6
        </p>
        <h1 className="mt-4 text-[clamp(2rem,4vw,3.3rem)] font-black leading-[1.05] tracking-[-0.035em] text-[#121a3a]">
          {titles[currentStep]}
        </h1>
        <p className="mt-4 text-base font-medium text-[#3e4a68]">{subtitles[currentStep]}</p>
      </div>
      <div className="pointer-events-none absolute right-3 top-0 hidden h-48 w-[360px] lg:block">
        <div className="absolute bottom-3 right-4 h-12 w-64 rounded-[50%] bg-[#eef2f6]" />
        <div className="absolute right-20 top-12 h-24 w-16 rounded-t-full bg-[#e9edf3]" />
        <div className="absolute right-4 top-20 h-20 w-16 rounded-t-full bg-[#e9edf3]" />
        <div className="absolute right-48 top-20 h-14 w-20 rounded-t-full bg-[#e9edf3]" />
        <div className="absolute left-6 top-10 h-4 w-14 rounded-full bg-[#eef2f6]" />
        <div className="absolute left-0 top-14 h-3 w-28 rounded-full bg-[#eef2f6]" />
        <div className="absolute bottom-4 left-12">
          <Mascot tone="green" />
        </div>
        <div className="absolute bottom-6 right-44 grid size-11 place-items-center rounded-full bg-[#6d7892] text-white shadow-lg">
          <MapPinned size={23} />
        </div>
        <div className="absolute bottom-2 right-14">
          <Mascot tone="purple" />
        </div>
      </div>
    </div>
  );
}

function QuestSidebar({
  balances,
  copied,
  copyWallet,
  currentConcept,
  currentStep,
  walletAddress
}: {
  balances: { eth: string; learn: string };
  copied: boolean;
  copyWallet: () => void;
  currentConcept: string;
  currentStep: number;
  walletAddress: string | null;
}) {
  const learnItems = [
    ["How to send tokens to another wallet", ExternalLink],
    ["What a transaction looks like while it's processing", Clock3],
    ["How to check your transaction on the blockchain", ShieldCheck],
    ["Why gas fees exist", HelpCircle]
  ] as const;

  return (
    <aside className="hidden flex-col gap-4 xl:flex">
      <Panel title="What you'll learn">
        <ul className="space-y-5">
          {learnItems.map(([item, Icon]) => (
            <li key={item} className="grid grid-cols-[24px_1fr] gap-3 text-sm leading-5 text-[#263452]">
              <Icon className="mt-0.5 text-[#536078]" size={17} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Your wallet">
        <div className="flex items-center gap-2">
          <p id="wallet-address" className="flex-1 font-mono text-sm font-black text-[#0b1026]">
            {shortAddress(walletAddress)}
          </p>
          <button
            id="copy-wallet"
            className="grid size-8 place-items-center rounded-md text-[#536078] transition hover:bg-[#f2f5fa]"
            disabled={!walletAddress}
            onClick={copyWallet}
            title="Copy wallet"
            type="button"
          >
            <Clipboard size={16} />
          </button>
        </div>
        <div className="mt-5 space-y-4">
          <WalletAsset
            id="eth-balance"
            icon={<Gem size={15} />}
            label="Sepolia ETH"
            tone="blue"
            value={`${balances.eth} ETH`}
          />
          <WalletAsset
            id="learn-balance"
            icon={<span className="text-sm font-black">L</span>}
            label="LEARN"
            tone="green"
            value={`${balances.learn} LEARN`}
          />
        </div>
        {copied ? <p className="mt-3 text-xs font-bold text-[#159351]">Copied</p> : null}
      </Panel>

      <Panel title="Current quest" tinted>
        <div className="grid grid-cols-[1fr_74px] gap-3">
          <div>
            <p className="text-sm font-black text-[#0b1026]">
              {currentStep <= 3 ? "Helping Alice" : "Following the trail"}
            </p>
            <p className="mt-2 text-xs leading-5 text-[#536078]">{currentConcept}</p>
          </div>
          <Mascot tone="purple" />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-1.5 flex-1 rounded-full bg-[#e1e8ef]">
            <div className="h-full w-1/3 rounded-full bg-[#4fb174]" />
          </div>
          <span className="text-xs font-bold text-[#536078]">0 / 25 LEARN sent</span>
        </div>
      </Panel>

      <div className="rounded-xl border border-[#f0d89a] bg-[#fff8e8] p-4">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.05em] text-[#7d5b13]">
          <Lightbulb size={16} fill="currentColor" />
          Pro tip
        </div>
        <p className="mt-3 text-xs leading-5 text-[#60420b]">
          Double-check addresses always. Crypto transactions cannot be undone.
        </p>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-[#dde4f0] bg-white p-4 text-sm">
        <div>
          <p className="font-black text-[#0b1026]">Stuck somewhere?</p>
          <button className="mt-1 text-left font-bold text-[#244a91] underline" type="button">
            Open the guide
          </button>
        </div>
        <BookOpen className="text-[#6d7892]" size={24} />
      </div>
    </aside>
  );
}

function BottomQuestRail({
  currentStep,
  goToStep,
  resetMission
}: {
  currentStep: number;
  goToStep: (step: number) => void;
  resetMission: () => void;
}) {
  const quests = [
    { title: "First Transaction", subtitle: "Send your first tokens", icon: Gem, step: 3, unlocked: true },
    { title: "Explorer", subtitle: "View a transaction", icon: Home, step: 5, unlocked: currentStep >= 5 },
    { title: "Token Trader", subtitle: "Swap your first token", icon: Repeat2, step: 6, unlocked: currentStep >= 6 },
    { title: "LP Apprentice", subtitle: "Add to liquidity", icon: Sparkles, step: 6, unlocked: false },
    { title: "Bridge Builder", subtitle: "Bridge to another chain", icon: ShieldCheck, step: 6, unlocked: false },
    { title: "DeFi Explorer", subtitle: "Try a DeFi app", icon: Home, step: 6, unlocked: false }
  ];

  return (
    <div className="border-t border-[#dde4f0] bg-white px-6 py-4 2xl:px-10">
      <div className="grid gap-4 lg:grid-cols-[80px_1fr_auto]">
        <p className="self-center text-xs font-black uppercase tracking-[0.08em] text-[#172449]">
          Quests
        </p>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {quests.map((quest, index) => {
            const Icon = quest.icon;
            const active = index === 0;

            return (
              <button
                key={quest.title}
                className={`relative grid min-h-[64px] grid-cols-[42px_1fr] items-center gap-3 rounded-xl border px-3 text-left transition ${
                  active
                    ? "border-[#9edab2] bg-[#eaf7ef]"
                    : "border-[#dde4f0] bg-white hover:border-[#aeb9c9]"
                }`}
                onClick={() => (quest.unlocked ? goToStep(quest.step) : undefined)}
                type="button"
              >
                <span className="grid size-10 place-items-center rounded-full border border-[#b9c5d7] bg-[#f3f6fa] text-[#172449]">
                  <Icon size={19} />
                </span>
                <span>
                  <span className="block text-xs font-black text-[#0b1026]">{quest.title}</span>
                  <span className="mt-0.5 block text-xs text-[#536078]">{quest.subtitle}</span>
                </span>
                {!quest.unlocked ? (
                  <LockKeyhole className="absolute right-3 top-3 text-[#8894aa]" size={12} />
                ) : null}
              </button>
            );
          })}
        </div>
        <button
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dde4f0] px-4 py-2 text-sm font-black text-[#536078] transition hover:border-[#9fcaae]"
          onClick={resetMission}
          type="button"
        >
          <RefreshCw size={16} />
          Reset
        </button>
      </div>
    </div>
  );
}

function Panel({
  children,
  tinted,
  title
}: {
  children: ReactNode;
  tinted?: boolean;
  title: string;
}) {
  return (
    <section
      className={`rounded-xl border border-[#dde4f0] p-5 shadow-[0_20px_70px_rgba(24,41,75,0.04)] ${
        tinted ? "bg-gradient-to-br from-white to-[#f2fbf5]" : "bg-white"
      }`}
    >
      <h2 className="mb-5 text-xs font-black uppercase tracking-[0.06em] text-[#111936]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function WalletAsset({
  icon,
  id,
  label,
  tone,
  value
}: {
  icon: ReactNode;
  id: string;
  label: string;
  tone: "blue" | "green";
  value: string;
}) {
  return (
    <div id={id} className="flex items-center gap-3">
      <span
        className={`grid size-8 place-items-center rounded-full text-sm font-black text-white ${
          tone === "blue" ? "bg-[#6578e8]" : "bg-[#57b878]"
        }`}
      >
        {icon}
      </span>
      <span className="flex-1 text-sm text-[#263452]">{label}</span>
      <span className="text-sm font-black text-[#0b1026]">{value}</span>
    </div>
  );
}

function Mascot({ tone }: { tone: "green" | "purple" }) {
  const green = tone === "green";

  return (
    <div className="relative h-[92px] w-[78px]" aria-hidden="true">
      <div
        className={`absolute bottom-0 left-3 h-16 w-14 rounded-[42%_42%_48%_48%] ${
          green ? "bg-[#66c98b]" : "bg-[#8d8bdc]"
        } shadow-[inset_-8px_-10px_0_rgba(0,0,0,0.08)]`}
      />
      <div
        className={`absolute bottom-10 left-2 h-11 w-14 rounded-[48%] ${
          green ? "bg-[#70d596]" : "bg-[#9998ea]"
        }`}
      />
      <div className="absolute bottom-[60px] left-5 size-1.5 rounded-full bg-[#10203c]" />
      <div className="absolute bottom-[60px] left-11 size-1.5 rounded-full bg-[#10203c]" />
      <div className="absolute bottom-11 left-8 h-1.5 w-5 rounded-b-full border-b-2 border-[#10203c]" />
      <div
        className={`absolute bottom-3 left-7 h-8 w-6 rounded-full ${
          green ? "bg-[#b8e7a3]" : "bg-[#c9c2ff]"
        }`}
      />
      {green ? (
        <>
          <div className="absolute bottom-14 left-0 h-8 w-4 -rotate-45 rounded-full bg-[#57b878]" />
          <div className="absolute bottom-16 right-2 h-8 w-4 rotate-45 rounded-full bg-[#57b878]" />
        </>
      ) : (
        <>
          <div className="absolute left-5 top-0 h-5 w-12 -rotate-12 rounded-full bg-[#5157b7]" />
          <div className="absolute left-7 top-1 h-9 w-8 -rotate-12 rounded-t-full bg-[#5157b7]" />
          <div className="absolute bottom-[108px] left-12 size-3 rounded-full bg-[#6f73cf]" />
        </>
      )}
    </div>
  );
}

function ConfigMissing({ issue }: { issue: string }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-8">
      <section className="max-w-2xl rounded-lg border border-line bg-paper/85 p-6 shadow-soft">
        <p className="text-sm font-semibold text-moss">Interactive Crypto Simulator</p>
        <h1 className="mt-2 font-display text-4xl font-bold text-ink">Learn Crypto by Doing</h1>
        <p className="mt-3 text-muted">
          Complete your first blockchain transaction in under 15 minutes.
        </p>
        <div className="mt-6 rounded-md border border-clay/50 bg-clay/10 p-4 text-sm text-ink">
          {issue} Add values to <code>.env.local</code> using <code>.env.example</code>.
        </div>
      </section>
    </main>
  );
}

function UnauthenticatedState({ ready, login }: { ready: boolean; login: () => void }) {
  return (
    <div className="grid min-h-[560px] place-items-center rounded-2xl border border-[#dde4f0] bg-white">
      <div className="max-w-xl text-center">
        <LockKeyhole className="mx-auto mb-5 text-[#159351]" size={42} />
        <h2 className="text-4xl font-black tracking-[-0.03em] text-[#111936]">
          Start with a safe test wallet
        </h2>
        <p className="mt-3 text-[#536078]">
          Sign in with Google, email, or Apple. Privy creates an embedded wallet for this mission.
        </p>
        <button
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#159351] px-5 py-3 font-black text-white shadow-[0_14px_30px_rgba(21,147,81,0.22)] transition hover:bg-[#128148] disabled:opacity-60"
          disabled={!ready}
          onClick={login}
          type="button"
        >
          <Wallet size={18} />
          Create wallet
        </button>
      </div>
    </div>
  );
}

function WalletStep({
  activeTour,
  copied,
  copyWallet,
  onContinue,
  startTour,
  walletAddress
}: {
  activeTour: string | null;
  copied: boolean;
  copyWallet: () => void;
  onContinue: () => void;
  startTour: (tourId: string) => void;
  walletAddress: string | null;
}) {
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_0.8fr]">
      <div className="rounded-2xl border border-[#dde4f0] bg-white p-6">
        <Wallet className="mb-8 text-[#159351]" size={42} />
        <h3 className="text-3xl font-black tracking-[-0.02em] text-[#111936]">Your wallet is ready</h3>
        <p className="mt-3 max-w-xl text-[#536078]">
          This public address is where test assets arrive. The wallet asks before any transaction is sent.
        </p>
        <div className="mt-6 rounded-xl border border-[#dde4f0] bg-[#f7f9fc] p-4">
          <p className="text-xs font-black uppercase text-[#536078]">Public address</p>
          <p className="mt-2 break-all font-mono text-sm">{walletAddress}</p>
        </div>
      </div>
      <div className="flex flex-col justify-between rounded-2xl border border-[#dde4f0] bg-white p-6">
        <div>
          <p className="text-sm font-black text-[#159351]">Concepts</p>
          <ul className="mt-3 space-y-3 text-sm text-[#536078]">
            <li>What is a wallet?</li>
            <li>What is a public address?</li>
            <li>Who controls this wallet?</li>
          </ul>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-[#dde4f0] px-3 py-2 text-sm font-bold transition hover:border-[#9fcaae]"
            disabled={activeTour === "wallet"}
            onClick={() => startTour("wallet")}
            type="button"
          >
            <Sparkles size={16} />
            Explain
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-[#dde4f0] px-3 py-2 text-sm font-bold transition hover:border-[#9fcaae]"
            onClick={copyWallet}
            type="button"
          >
            <Clipboard size={16} />
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-[#159351] px-3 py-2 text-sm font-black text-white transition hover:bg-[#128148]"
            onClick={onContinue}
            type="button"
          >
            Continue
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

function ReceiveStep({
  claimFunds,
  error,
  status,
  walletAddress
}: {
  claimFunds: () => void;
  error: string | null;
  status: string;
  walletAddress: string | null;
}) {
  const loading = status === "funding";

  return (
    <div className="grid gap-5">
      <div className="rounded-2xl border border-[#dde4f0] bg-white p-6">
        <h3 className="text-3xl font-black tracking-[-0.02em] text-[#111936]">Receive test assets</h3>
        <p className="mt-3 max-w-2xl text-[#536078]">
          The simulator sends a little Sepolia ETH for gas and LEARN tokens for the mission.
        </p>
      </div>
      <div className="rounded-2xl border border-[#dde4f0] bg-white p-6">
        <p className="text-sm font-bold text-[#536078]">Destination</p>
        <p className="mt-2 break-all font-mono text-sm">{walletAddress}</p>
        <button
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#159351] px-4 py-3 text-sm font-black text-white transition hover:bg-[#128148] disabled:opacity-60"
          disabled={loading || !walletAddress}
          onClick={claimFunds}
          type="button"
        >
          {loading ? <Loader2 className="animate-spin" size={18} /> : <Waves size={18} />}
          {loading ? "Funding wallet" : "Receive assets"}
        </button>
        {status === "funded" ? (
          <p className="mt-4 text-sm font-bold text-[#159351]">Funds arrived.</p>
        ) : null}
        {error ? <p className="mt-4 text-sm text-[#b06018]">{error}</p> : null}
      </div>
    </div>
  );
}

function BlockchainStep({ onContinue }: { onContinue: () => void }) {
  const nodes = ["Wallet", "Transaction", "Ethereum Network", "Confirmation", "Recipient"];

  return (
    <div className="grid gap-6 rounded-2xl border border-[#dde4f0] bg-white p-6">
      <div>
        <h3 className="text-3xl font-black tracking-[-0.02em] text-[#111936]">What happens after you click send?</h3>
        <p className="mt-3 max-w-2xl text-[#536078]">
          Follow the path once. Then you will send a real testnet transaction.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-5">
        {nodes.map((node, index) => (
          <div key={node} className="relative rounded-xl border border-[#dde4f0] bg-[#fbfcff] p-4 text-center">
            <div className="mx-auto grid size-10 place-items-center rounded-full bg-[#159351] text-white">
              {index + 1}
            </div>
            <p className="mt-3 text-sm font-bold">{node}</p>
            {index < nodes.length - 1 ? (
              <ArrowRight className="absolute -right-5 top-1/2 hidden -translate-y-1/2 text-[#159351] md:block" />
            ) : null}
          </div>
        ))}
      </div>
      <button
        className="w-fit rounded-lg bg-[#159351] px-4 py-3 text-sm font-black text-white transition hover:bg-[#128148]"
        onClick={onContinue}
        type="button"
      >
        Send 25 LEARN
      </button>
    </div>
  );
}

function SendStep({
  error,
  form,
  sendLearn,
  setField,
  startTour,
  status
}: {
  error: string | null;
  form: { recipient: string; token: "LEARN"; amount: string };
  sendLearn: () => void;
  setField: (field: "recipient" | "token" | "amount", value: string) => void;
  startTour: (tourId: string) => void;
  status: string;
}) {
  const busy = status === "signing" || status === "pending";

  return (
    <div className="rounded-2xl border border-[#dde4f0] bg-white p-6 shadow-[0_22px_80px_rgba(25,42,82,0.05)]">
      <div className="mb-5 rounded-xl border border-[#ded7ff] bg-[#f8f5ff] px-5 py-4">
        <div className="grid grid-cols-[30px_1fr] gap-3">
          <span className="grid size-8 place-items-center rounded-full bg-[#eee9ff] text-[#715ce5]">
            <Lightbulb size={18} />
          </span>
          <p className="text-sm leading-6 text-[#27365a]">
            You&apos;re about to create a real transaction on the Sepolia testnet.
            <br />
            Don&apos;t worry, it&apos;s safe and free!
          </p>
        </div>
      </div>

      <form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void sendLearn();
        }}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_216px]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <label className="text-base font-black text-[#111936]" htmlFor="recipient-field">
                1. Recipient address
              </label>
              <button
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2e426c]"
                onClick={() => startTour("send")}
                type="button"
              >
                Who is Alice?
                <HelpCircle size={15} />
              </button>
            </div>
            <div className="relative">
              <input
                id="recipient-field"
                className="h-14 w-full rounded-lg border border-[#7cc995] bg-white px-14 pr-12 font-mono text-base font-black text-[#0b1026] shadow-[0_0_0_3px_rgba(124,201,149,0.08)]"
                onChange={(event) => setField("recipient", event.target.value)}
                value={form.recipient}
              />
              <span className="absolute left-4 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-[#9167dd] text-sm font-black text-white">
                A
              </span>
              <Check className="absolute right-4 top-1/2 -translate-y-1/2 text-[#159351]" size={22} />
            </div>
            <p className="mt-2 text-sm font-medium text-[#536078]">Looks good! This is Alice&apos;s wallet.</p>
          </div>
          <CoachNote>Wallet addresses are like email addresses. Make sure it&apos;s correct!</CoachNote>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_216px]">
          <div>
            <label className="mb-3 block text-base font-black text-[#111936]" htmlFor="token-field">
              2. Choose token
            </label>
            <div className="relative">
              <select
                id="token-field"
                className="h-14 w-full appearance-none rounded-lg border border-[#dde4f0] bg-white px-14 pr-36 text-base font-black text-[#111936]"
                onChange={(event) => setField("token", event.target.value)}
                value={form.token}
              >
                <option value="LEARN">LEARN</option>
              </select>
              <span className="absolute left-4 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-[#57b878] text-sm font-black text-white">
                L
              </span>
              <span className="absolute right-10 top-1/2 -translate-y-1/2 text-sm font-medium text-[#536078]">
                Balance: 250 LEARN
              </span>
              <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#536078]" size={17} />
            </div>
          </div>
          <CoachNote>LEARN is a test token we use in this simulator.</CoachNote>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_216px]">
          <div>
            <label className="mb-3 block text-base font-black text-[#111936]" htmlFor="amount-field">
              3. Amount
            </label>
            <div className="relative">
              <input
                id="amount-field"
                className="h-14 w-full rounded-lg border border-[#dde4f0] bg-white px-4 pr-36 text-base font-black text-[#111936]"
                onChange={(event) => setField("amount", event.target.value)}
                value={form.amount}
              />
              <span className="absolute right-16 top-1/2 -translate-y-1/2 text-base font-black text-[#111936]">
                LEARN
              </span>
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-[#dde4f0] px-2.5 py-1 text-sm font-bold text-[#27365a]"
                onClick={() => setField("amount", "25")}
                type="button"
              >
                Max
              </button>
            </div>
            <p className="mt-2 text-sm font-medium text-[#536078]">
              You&apos;ll have 225 LEARN left after this.
            </p>
          </div>
          <CoachNote>Try sending a small amount first. You can always send more later.</CoachNote>
        </div>

        {error ? <p className="text-sm font-bold text-[#b06018]">{error}</p> : null}

        <div className="grid rounded-xl border border-[#dde4f0] bg-[#fbfcff] md:grid-cols-3">
          <InfoCell icon={<Gem className="text-[#6578e8]" size={20} />} label="Network" value="Sepolia Testnet" />
          <InfoCell label="Network fee (gas)" value="~ 0.00012 ETH" subvalue="$0.00" />
          <InfoCell label="Why gas?" value="Gas pays for the computers that process transactions." />
        </div>

        <button
          id="send-button"
          className="inline-flex h-14 w-full items-center justify-center gap-3 rounded-lg bg-[#159351] text-base font-black text-white shadow-[0_16px_34px_rgba(21,147,81,0.22)] transition hover:bg-[#128148] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? <Loader2 className="animate-spin" size={20} /> : null}
          {status === "signing" ? "Open wallet" : "Review & Send Transaction"}
          <ArrowRight size={20} />
        </button>

        <p className="flex items-center justify-center gap-2 text-xs font-medium text-[#536078]">
          <LockKeyhole size={14} />
          You&apos;ll need to sign with your wallet in the next step.
        </p>
      </form>
    </div>
  );
}

function CoachNote({ children }: { children: ReactNode }) {
  return (
    <div className="relative self-end rounded-lg border border-[#f0d89a] bg-[#fff8e8] px-4 py-4 text-sm leading-5 text-[#5b4111] before:absolute before:-left-5 before:top-1/2 before:h-px before:w-5 before:bg-[#e6aa2a] after:absolute after:-left-2 after:top-1/2 after:size-2 after:-translate-y-1/2 after:rotate-45 after:border-b-2 after:border-l-2 after:border-[#e6aa2a]">
      {children}
    </div>
  );
}

function InfoCell({
  icon,
  label,
  subvalue,
  value
}: {
  icon?: ReactNode;
  label: string;
  subvalue?: string;
  value: string;
}) {
  return (
    <div className="flex min-h-[74px] items-center gap-3 border-[#dde4f0] px-5 py-4 md:border-r last:md:border-r-0">
      {icon}
      <div>
        <p className="text-xs font-black text-[#172449]">{label}</p>
        <p className="mt-1 text-sm font-medium text-[#263452]">{value}</p>
        {subvalue ? <p className="text-xs text-[#536078]">{subvalue}</p> : null}
      </div>
    </div>
  );
}

function PendingStep({ hash, status }: { hash: string | null; status: string }) {
  return (
    <div className="grid min-h-[420px] place-items-center text-center">
      <div className="max-w-xl">
        <Clock3 className="mx-auto mb-5 text-moss" size={46} />
        <h3 className="font-display text-4xl font-bold">
          {status === "confirmed" ? "Confirmed" : "Transaction pending"}
        </h3>
        <p className="mt-3 text-muted">
          Your transaction has been broadcast. Validators are including it. Waiting is normal.
        </p>
        {hash ? (
          <p className="mt-5 break-all rounded-md border border-line bg-paper p-3 font-mono text-xs">
            {hash}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ExplorerStep({
  explorerTransaction,
  loadExplorer,
  onContinue,
  startTour,
  txHash
}: {
  explorerTransaction: ExplorerTransaction | null;
  loadExplorer: () => void;
  onContinue: () => void;
  startTour: (tourId: string) => void;
  txHash: string | null;
}) {
  return (
    <div id="explorer-panel" className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-3xl font-bold">Built-in explorer</h3>
          <p className="mt-2 text-muted">Blockchain data is public. Anyone can inspect transactions.</p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-semibold transition hover:border-moss"
          onClick={() => startTour("explorer")}
          type="button"
        >
          <Sparkles size={16} />
          Explain
        </button>
      </div>
      <div id="tx-hash" className="rounded-lg border border-line bg-paper p-4">
        <p className="text-xs font-semibold uppercase text-muted">Hash</p>
        <p className="mt-2 break-all font-mono text-sm">{txHash ?? "No transaction yet"}</p>
      </div>
      {explorerTransaction ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          <ExplorerRow label="Status" value={explorerTransaction.status} />
          <ExplorerRow label="From" value={shortAddress(explorerTransaction.from)} />
          <ExplorerRow label="To" value={shortAddress(explorerTransaction.to)} />
          <ExplorerRow label="Block Number" value={explorerTransaction.blockNumber ?? "Pending"} />
          <ExplorerRow label="Gas Used" value={explorerTransaction.gasUsed ?? "Pending"} />
          <ExplorerRow
            label="Timestamp"
            value={
              explorerTransaction.timestamp
                ? new Date(explorerTransaction.timestamp).toLocaleString()
                : "Pending"
            }
          />
        </dl>
      ) : (
        <button
          className="w-fit rounded-md bg-ink px-4 py-3 text-sm font-bold text-paper transition hover:bg-moss"
          onClick={() => loadExplorer()}
          type="button"
        >
          Load explorer data
        </button>
      )}
      <button
        className="w-fit rounded-md bg-ink px-4 py-3 text-sm font-bold text-paper transition hover:bg-moss"
        onClick={onContinue}
        type="button"
      >
        Continue to swap
      </button>
    </div>
  );
}

function SwapStep({
  completeSwap,
  previewSwap,
  startTour,
  status,
  swapPreview
}: {
  completeSwap: () => void;
  previewSwap: () => void;
  startTour: (tourId: string) => void;
  status: string;
  swapPreview: { inputAmount: string; outputAmount: string; rate: string; slippage: string; priceImpact: string };
}) {
  return (
    <div id="swap-panel" className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="rounded-lg border border-line p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-3xl font-bold">Mock DEX</h3>
          <button
            className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-semibold transition hover:border-moss"
            onClick={() => startTour("swap")}
            type="button"
          >
            <Sparkles size={16} />
            Explain
          </button>
        </div>
        <div className="mt-5 grid gap-3">
          <div className="rounded-lg bg-ink/5 p-4">
            <p className="text-sm font-semibold text-muted">You pay</p>
            <p className="mt-2 text-3xl font-bold">25 LEARN</p>
          </div>
          <div className="grid place-items-center">
            <ArrowRight className="rotate-90 text-moss" />
          </div>
          <div className="rounded-lg bg-moss/10 p-4">
            <p className="text-sm font-semibold text-muted">You receive</p>
            <p className="mt-2 text-3xl font-bold">{swapPreview.outputAmount} ETH</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            className="rounded-md border border-line px-3 py-2 text-sm font-semibold transition hover:border-moss"
            onClick={previewSwap}
            type="button"
          >
            Preview quote
          </button>
          <button
            className="rounded-md bg-ink px-4 py-3 text-sm font-bold text-paper transition hover:bg-moss"
            onClick={completeSwap}
            type="button"
          >
            Swap
          </button>
        </div>
      </div>
      <div className="rounded-lg bg-blue/10 p-5">
        <p className="text-sm font-bold text-blue">Quote details</p>
        <dl className="mt-4 grid gap-3 text-sm">
          <ExplorerRow label="Rate" value={swapPreview.rate} />
          <ExplorerRow label="Slippage" value={swapPreview.slippage} />
          <ExplorerRow label="Price impact" value={swapPreview.priceImpact} />
          <ExplorerRow label="Mode" value={status === "complete" ? "Swapped" : "Simulated"} />
        </dl>
      </div>
    </div>
  );
}

function CompletionStep({ onFinish }: { onFinish: () => void }) {
  const wins = [
    "Created a wallet",
    "Received crypto",
    "Sent a transaction",
    "Viewed it on-chain",
    "Swapped a token"
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="rounded-lg bg-moss p-6 text-paper">
        <BadgeCheck className="mb-8" size={54} />
        <h3 className="font-display text-4xl font-bold">Mission Complete</h3>
        <p className="mt-3 text-paper/80">
          You used a wallet, sent a blockchain transaction, checked the public record, and tried a swap.
        </p>
        <button
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-paper px-4 py-3 text-sm font-bold text-ink transition hover:bg-paper/90"
          onClick={onFinish}
          type="button"
        >
          <ExternalLink size={18} />
          Save badge
        </button>
      </div>
      <div className="rounded-lg border border-line p-5">
        <p className="text-sm font-bold text-muted">You successfully</p>
        <ul className="mt-4 space-y-3">
          {wins.map((win) => (
            <li key={win} className="flex items-center gap-3 text-sm font-semibold">
              <span className="grid size-7 place-items-center rounded-full bg-moss text-paper">
                <Check size={15} />
              </span>
              {win}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ExplorerRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line/80 bg-paper/70 p-3">
      <dt className="text-xs font-semibold uppercase text-muted">{label}</dt>
      <dd className="mt-1 break-all text-sm font-bold text-ink">{value}</dd>
    </div>
  );
}
