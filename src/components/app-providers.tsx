"use client";

import { PrivyProvider } from "@privy-io/react-auth";
import type { ReactNode } from "react";
import { publicEnv } from "@/lib/env";

export function AppProviders({ children }: { children: ReactNode }) {
  if (!publicEnv.privyAppId) {
    return <>{children}</>;
  }

  return (
    <PrivyProvider
      appId={publicEnv.privyAppId || "missing-privy-app-id"}
      config={{
        loginMethods: ["email", "google", "apple"],
        embeddedWallets: {
          createOnLogin: "users-without-wallets"
        },
        appearance: {
          theme: "light",
          accentColor: "#3f7f5b",
          logo: undefined
        }
      }}
    >
      {children}
    </PrivyProvider>
  );
}
