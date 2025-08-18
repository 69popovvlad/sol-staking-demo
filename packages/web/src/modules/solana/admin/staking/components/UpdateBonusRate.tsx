"use client";

import { FC, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const UpdateBonusRate: FC = ({}) => {
  const [bonusRate, setBonusRate] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const { connection } = useConnection();
  const walletContext = useWallet();

  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const handleUpdateBonusRate = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !bonusRate ||
      parseFloat(bonusRate) <= 0
    )
      return;

    // Convert percentage to the correct format for the program
    // Assuming the bonus rate is in percentage per day, converting to per-second rate
    const bonusRatePerDay = parseFloat(bonusRate);
    const bonusRatePerSecond = new BN(
      Math.floor((bonusRatePerDay * 1e18) / (86400 * 100))
    );

    setIsLoading(true);
    try {
      // Use instruction-based API
      const ix = await solanaAdmin.proxyStakingApi.updateBonusRateInstruction(
        walletContext.publicKey,
        programsContext.proxyOwner,
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint,
        bonusRatePerSecond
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
          `Failed to update bonus rate: ${JSON.stringify(txResult.value.err)}`
        );
      }

      setBonusRate("");
      console.log("Bonus rate updated successfully!");
    } catch (error) {
      console.error("Error updating bonus rate:", error);
      console.log(`Error updating bonus rate: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Update Bonus Rate</h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="bonus-rate" className="text-sm opacity-70">
            New Bonus Rate (% per day)
          </label>
          <input
            id="bonus-rate"
            type="number"
            placeholder="0.0"
            value={bonusRate}
            onChange={(e) => setBonusRate(e.target.value)}
            min="0"
            step="0.000001"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <button
          onClick={handleUpdateBonusRate}
          disabled={
            isLoading ||
            !bonusRate ||
            parseFloat(bonusRate) <= 0 ||
            !walletContext.connected ||
            !walletContext.publicKey
          }
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              parseFloat(bonusRate) > 0 && walletContext.publicKey
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isLoading
            ? "Processing..."
            : walletContext.publicKey
              ? "Update Bonus Rate"
              : "Connect Wallet"}
        </button>
      </div>
    </div>
  );
};

export default UpdateBonusRate;
