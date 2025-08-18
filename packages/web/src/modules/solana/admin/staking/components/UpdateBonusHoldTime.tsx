"use client";

import { FC, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const UpdateBonusHoldTime: FC = ({}) => {
  const [bonusHoldTime, setBonusHoldTime] = useState<string>("1");
  const [isLoading, setIsLoading] = useState(false);
  const { connection } = useConnection();
  const walletContext = useWallet();

  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const handleUpdateBonusHoldTime = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !bonusHoldTime ||
      parseFloat(bonusHoldTime) <= 0
    )
      return;

    // Convert day to the correct format for the program (in sec)
    const bonusHoldTimeInSec = Number(bonusHoldTime) * 24 * 60 * 60;

    setIsLoading(true);
    try {
      // Use instruction-based API
      const ix =
        await solanaAdmin.proxyStakingApi.updateBonusTimeDiffInstruction(
          walletContext.publicKey,
          programsContext.proxyOwner,
          programsContext.stakingMint,
          programsContext.rewardsMint,
          bonusHoldTimeInSec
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
          `Failed to update bonus hold time: ${JSON.stringify(txResult.value.err)}`
        );
      }

      setBonusHoldTime("");
      console.log("Bonus hold time updated successfully!");
    } catch (error) {
      console.error("Error updating bonus hold time:", error);
      console.log(`Error updating bonus hold time: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Update Bonus Hold Time</h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="bonus-hold-time" className="text-sm opacity-70">
            (Bonus) Min Hold Time (in days)
          </label>
          <input
            id="bonus-hold-time"
            type="number"
            placeholder="1"
            value={bonusHoldTime}
            onChange={(e) => setBonusHoldTime(e.target.value)}
            min="0"
            step="0.1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1 means at least 1 day
          </span>
        </div>

        <button
          onClick={handleUpdateBonusHoldTime}
          disabled={
            isLoading ||
            !bonusHoldTime ||
            parseFloat(bonusHoldTime) <= 0 ||
            !walletContext.connected ||
            !walletContext.publicKey
          }
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              parseFloat(bonusHoldTime) > 0 && walletContext.publicKey
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isLoading
            ? "Processing..."
            : walletContext.publicKey
              ? "Update Bonus Hold Time"
              : "Connect Wallet"}
        </button>
      </div>
    </div>
  );
};

export default UpdateBonusHoldTime;
