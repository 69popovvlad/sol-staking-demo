"use client";

import { FC, ReactNode, useEffect, useState } from "react";
import { WalletContextProvider } from "@/modules/solana/common/providers/components/WalletContextProvider";
import { ReferralProvider } from "@/modules/solana/common/providers/components/ReferralProvider";
import {
  InitialAddresses,
  ProgramsContextProvider,
} from "@/modules/solana/common/providers/components/ProgramsContextProvider";

interface ProvidersProps {
  children: ReactNode;
  initial: InitialAddresses;
}

const Providers: FC<ProvidersProps> = ({ children, initial }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <WalletContextProvider>
      <ReferralProvider>
        <ProgramsContextProvider initial={initial}>
          {children}
        </ProgramsContextProvider>
      </ReferralProvider>
    </WalletContextProvider>
  );
};

export default Providers;
