"use client";

import dynamic from "next/dynamic";
import { FC } from "react";

// Dynamically import WalletButton to ensure it's only rendered on the client-side
// after the necessary providers from WalletContextProvider are established.
const ClientSideWalletButton = dynamic(
  () => import("./WalletButton").then((mod) => mod.default), // Assuming WalletButton.tsx has a default export
  {
    ssr: false, // Disable server-side rendering for this component
    loading: () => (
      // Placeholder to show while the component is loading on the client
      <div className="wallet-button-placeholder h-10 w-32 bg-gray-200 dark:bg-gray-700 rounded-md animate-pulse"></div>
    ),
  }
);

const DynamicWalletButton: FC = () => {
  // This component now just renders the dynamically imported client-side button.
  // The responsibility of ensuring providers are ready before this point lies with
  // Providers.tsx and WalletContextProvider.tsx.
  return <ClientSideWalletButton />;
};

export default DynamicWalletButton;
