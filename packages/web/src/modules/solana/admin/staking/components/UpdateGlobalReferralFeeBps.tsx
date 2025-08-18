"use client";

import { FC, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const UpdateGlobalReferralFeeBps: FC = ({}) => {
  const [referralFeeBps, setReferralFeeBps] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const { connection } = useConnection();
  const walletContext = useWallet();

  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const handleUpdateReferralFeeBps = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !referralFeeBps ||
      parseFloat(referralFeeBps) <= 0
    )
      return;

    console.log("referralFeeBps", referralFeeBps);
    console.log("parseFloat(referralFeeBps", parseFloat(referralFeeBps));

    // Convert percentage to the correct format for the program
    const referralFeeBPSConverted = parseFloat(referralFeeBps) * 100;
    console.log("referralFeeBPSConverted", referralFeeBPSConverted);

    setIsLoading(true);
    try {
      // Use instruction-based API
      const ix =
        await solanaAdmin.proxyStakingApi.updateGlobalReferralFeeBpsInstruction(
          walletContext.publicKey,
          programsContext.proxyOwner,
          programsContext.stakingMint,
          programsContext.rewardsMint,
          referralFeeBPSConverted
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
          `Failed to update referral fee bps: ${JSON.stringify(txResult.value.err)}`
        );
      }

      setReferralFeeBps("");
      console.log("Referral fee bps updated successfully!");
    } catch (error) {
      console.error("Error updating referral fee bps:", error);
      console.log(`Error updating referral fee bps: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Update Referral Fee BPS</h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="referral-fee-bps" className="text-sm opacity-70">
            New Referral Fee BPS (%)
          </label>
          <input
            id="referral-fee-bps"
            type="number"
            placeholder="0.0"
            value={referralFeeBps}
            onChange={(e) => setReferralFeeBps(e.target.value)}
            min="0"
            step="0.01"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1.5 means 1.5% of the claim
          </span>
        </div>

        <button
          onClick={handleUpdateReferralFeeBps}
          disabled={
            isLoading ||
            !referralFeeBps ||
            parseFloat(referralFeeBps) <= 0 ||
            !walletContext.connected ||
            !walletContext.publicKey
          }
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              parseFloat(referralFeeBps) > 0 && walletContext.publicKey
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isLoading
            ? "Processing..."
            : walletContext.publicKey
              ? "Update Referral Fee BPS"
              : "Connect Wallet"}
        </button>
      </div>
    </div>
  );
};

export default UpdateGlobalReferralFeeBps;
