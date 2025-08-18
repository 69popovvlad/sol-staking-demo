"use client";

import { FC, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const UpdateFee: FC = ({}) => {
  const [fee, setFee] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const { connection } = useConnection();
  const walletContext = useWallet();

  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const handleUpdateFee = async () => {
    if (!walletContext.connected || !walletContext.publicKey || !fee) return;

    setIsLoading(true);
    try {
      // Convert percentage to basis points (1% = 100 basis points)
      // Example: 0.05% = 50 basis points
      const feeInBasisPoints = new BN(parseFloat(fee) * 1000);

      // Use instruction-based API
      const ix = await solanaAdmin.proxyStakingApi.updateFeeInstruction(
        walletContext.publicKey,
        programsContext.proxyOwner,
        programsContext.stakingMint,
        programsContext.rewardsMint,
        feeInBasisPoints
      );

      // Create and send transaction
      const transaction = new Transaction().add(ix);
      const txResult = await sendTransaction(
        connection,
        transaction,
        walletContext
      );

      if (txResult.value.err) {
        throw new Error(
          `Failed to update fee: ${JSON.stringify(txResult.value.err)}`
        );
      }

      setFee("");
      console.log("Fee updated successfully!");
    } catch (error) {
      console.error("Error updating fee:", error);
      console.log(`Error updating fee: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Update Fee Percentage</h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="fee-percentage" className="text-sm opacity-70">
            New Fee Percentage (%)
          </label>
          <input
            id="fee-percentage"
            type="number"
            placeholder="0.0"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            min="0"
            step="0.01"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <div className="text-xs opacity-70">
            Example: 0.05 for a 0.05% fee
          </div>
        </div>

        <button
          onClick={handleUpdateFee}
          disabled={
            isLoading ||
            !fee ||
            parseFloat(fee) < 0 ||
            !walletContext.connected ||
            !walletContext.publicKey
          }
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              fee && parseFloat(fee) >= 0 && walletContext.publicKey
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isLoading
            ? "Processing..."
            : walletContext.publicKey
              ? "Update Fee"
              : "Connect Wallet"}
        </button>
      </div>
    </div>
  );
};

export default UpdateFee;
