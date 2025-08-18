"use client";

import { FC, ReactNode, useMemo, useEffect, useState } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";

// Import the wallet adapter styles
import "@solana/wallet-adapter-react-ui/styles.css";

interface WalletContextProviderProps {
  children: ReactNode;
}

export const WalletContextProvider: FC<WalletContextProviderProps> = ({
  children,
}) => {
  // State to track if we're on the client (client-side mount for this provider itself)
  const [mounted, setMounted] = useState(false);

  // The network can be set to 'devnet', 'testnet', or 'mainnet-beta'
  const network = WalletAdapterNetwork.Devnet;

  // Endpoint for the ConnectionProvider
  const endpoint = useMemo(
    () =>
      process.env.NEXT_PUBLIC_ANCHOR_PROVIDER_URL ||
      `https://api.${network}.solana.com`,
    [network]
  );

  // Wallets to support
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  // Set mounted to true only on the client side
  useEffect(() => {
    setMounted(true);
  }, []);

  // If not mounted on the client yet, return null to prevent SSR/hydration issues
  // with components that rely on these providers.
  if (!mounted) {
    return null;
  }

  // Once mounted, render the full provider stack with the children.
  // Components inside {children} (like DynamicWalletButton) can then safely use
  // useConnection, useWallet, etc.
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};
