import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  LAMPORTS_PER_SOL,
  TransactionConfirmationStrategy,
} from "@solana/web3.js";
import { FC, useEffect, useState } from "react";

const AirdropRequest: FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [balance, setBalance] = useState("0.00");
  const walletContext = useWallet();
  const { connection } = useConnection();

  useEffect(() => {
    const fetchUserBalance = async () => {
      if (!walletContext.connected || !walletContext.publicKey) return;

      try {
        const lamports = await connection.getBalance(
          walletContext.publicKey,
          "confirmed"
        );

        const formattedBalance = (Number(lamports) / LAMPORTS_PER_SOL).toFixed(
          2
        );
        setBalance(formattedBalance);
      } catch (error) {
        console.error("Error balance fetching:", error);
      }
    };

    fetchUserBalance();

    // Refresh data periodically
    const intervalId = setInterval(fetchUserBalance, 5_000);
    return () => clearInterval(intervalId);
  }, [connection, walletContext]);

  const handleAirdrop = async () => {
    if (!walletContext.connected || !walletContext.publicKey) return;

    setIsLoading(true);

    try {
      const airdropSignatureAdmin = await connection.requestAirdrop(
        walletContext.publicKey,
        10 * LAMPORTS_PER_SOL
      );
      await connection.confirmTransaction(
        {
          signature: airdropSignatureAdmin,
        } as TransactionConfirmationStrategy,
        "confirmed"
      );
    } catch (error) {
      console.error("Error airdrop SOL:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
        <h2 className="text-lg font-bold mb-4">Airdrop Request</h2>
        <div className="flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <span className="text-sm opacity-70">Request 10 SOL</span>
            <button
              onClick={handleAirdrop}
              disabled={
                isLoading ||
                !walletContext.connected ||
                !walletContext.publicKey
              }
              className={`
          rounded-full border border-solid transition-colors flex items-center justify-center
          ${
            walletContext.connected && walletContext.publicKey
              ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
              : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
          }
          h-10 px-4 mt-2
        `}
            >
              {isLoading
                ? "Processing..."
                : walletContext.connected && walletContext.publicKey
                  ? "Request"
                  : "Connect Wallet"}
            </button>
          </div>
          <div className="text-xs text-right opacity-70">
            Balance: {balance} SOL
          </div>
        </div>
      </div>
    </>
  );
};

export default AirdropRequest;
