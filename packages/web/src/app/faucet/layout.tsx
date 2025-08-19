"use client";

import { ReactNode } from "react";
import { SolanaUserProvider } from "@/modules/solana/user/providers/components/SolanaUserProvider";
import { WalletConnectionGate } from "@/modules/solana/common/components/WalletConnectionGate";

export default function UserLayout({ children }: { children: ReactNode }) {
  return (
    <WalletConnectionGate>
      <SolanaUserProvider>{children}</SolanaUserProvider>
    </WalletConnectionGate>
  );
}
