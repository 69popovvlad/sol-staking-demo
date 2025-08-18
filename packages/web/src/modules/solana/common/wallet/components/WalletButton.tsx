"use client";

import { FC } from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

// Ensure CSS is imported if not globally handled
// import '@solana/wallet-adapter-react-ui/styles.css'; // Already in WalletContextProvider

const WalletButton: FC = () => {
  // The WalletMultiButton should handle its own state if providers are available.
  // The WalletContextProvider handles the mounting.
  return (
    <div className="flex items-center">
      <WalletMultiButton className="wallet-button" />
    </div>
  );
};

export default WalletButton;
