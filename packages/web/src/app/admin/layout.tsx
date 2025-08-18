"use client";

import { ReactNode } from "react";
import { SolanaAdminProvider } from "@/modules/solana/admin/providers/components/SolanaAdminProvider";
import { WalletConnectionGate } from "@/modules/solana/common/components/WalletConnectionGate";

export default function UserLayout({ children }: { children: ReactNode }) {
  return (
    <WalletConnectionGate>
      <SolanaAdminProvider>{children}</SolanaAdminProvider>
    </WalletConnectionGate>
  );
}
