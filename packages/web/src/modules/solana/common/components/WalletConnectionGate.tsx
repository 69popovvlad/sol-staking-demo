import { ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Wallet, Loader2 } from "lucide-react";

interface WalletConnectionGateProps {
  children: ReactNode;
}

export function WalletConnectionGate({ children }: WalletConnectionGateProps) {
  const { connected, connecting } = useWallet();

  if (connecting) {
    return (
      <div className="min-h-screen bg-white dark:bg-black">
        <div className="flex items-center justify-center min-h-screen px-6">
          <div className="text-center">
            <Loader2 className="w-8 h-8 text-gray-900 dark:text-white animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
              Connecting to Wallet
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Please wait while we establish connection to your wallet...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="min-h-screen bg-white dark:bg-black">
        <div className="flex items-center justify-center min-h-screen px-6">
          <div className="text-center p-8 border border-gray-300 dark:border-white rounded max-w-md w-full">
            <Wallet className="w-8 h-8 text-gray-900 dark:text-white mx-auto mb-4" />

            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              Wallet Connection Required
            </h2>

            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Please connect your Solana wallet using the button in the top
              right corner to access the application.
            </p>

            <div className="p-4 border border-gray-300 dark:border-gray-600 rounded">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                The application features will be available after connecting your
                wallet.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
