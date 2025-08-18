"use client";

import { FC, useState } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { Transaction, PublicKey } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const UpdateReferrerFeeBps: FC = ({}) => {
  const [referrerAddress, setReferrerAddress] = useState<string>("");
  const [referralFeeBps, setReferralFeeBps] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [referralsCount, setReferralsCount] = useState<number>(0);
  const [isLoadingReferrals, setIsLoadingReferrals] = useState(false);

  const { connection } = useConnection();
  const walletContext = useWallet();

  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const handleLoadReferrals = async () => {
    if (!referrerAddress) return;

    setIsLoadingReferrals(true);
    try {
      const referrerPubkey = new PublicKey(referrerAddress);
      const referrals =
        await solanaAdmin.stakingPdaApi.getAllReferrals(referrerPubkey);
      setReferralsCount(referrals.length);
      console.log(`Found ${referrals.length} referrals for ${referrerAddress}`);
    } catch (error) {
      console.error("Error loading referrals:", error);
      setReferralsCount(0);
    } finally {
      setIsLoadingReferrals(false);
    }
  };

  const handleUpdateReferralFeeBps = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !referralFeeBps ||
      !referrerAddress ||
      parseFloat(referralFeeBps) <= 0
    )
      return;

    console.log("referralFeeBps", referralFeeBps);
    console.log("referrerAddress", referrerAddress);

    // Convert percentage to basis points
    const referralFeeBPSConverted = parseFloat(referralFeeBps) * 100;
    console.log("referralFeeBPSConverted", referralFeeBPSConverted);

    setIsLoading(true);
    try {
      const referrerPubkey = new PublicKey(referrerAddress);

      // Step 1: Get all referrals for this referrer
      const referralUsers =
        await solanaAdmin.stakingPdaApi.getAllReferrals(referrerPubkey);
      console.log(`Processing ${referralUsers.length} referrals`);

      // Step 2: Create claim rewards instructions for each referral
      const claimInstructions = await Promise.all(
        referralUsers.map(async (userAddress) => {
          return await solanaAdmin.proxyStakingApi.claimReferrerRewardsInstruction(
            walletContext.publicKey!,
            programsContext.proxyOwner,
            new PublicKey(userAddress),
            programsContext.stakingMint,
            programsContext.rewardsMint
          );
        })
      );

      // Step 3: Send claim rewards transactions first (in batches if needed)
      if (claimInstructions.length > 0) {
        // Process in batches of 3-5 instructions per transaction to avoid size limits
        const batchSize = 4;
        for (let i = 0; i < claimInstructions.length; i += batchSize) {
          const batch = claimInstructions.slice(i, i + batchSize);
          const claimTransaction = new Transaction().add(...batch);

          const claimTxResult = await sendTransaction(
            connection,
            claimTransaction,
            walletContext
          );

          if (claimTxResult.value.err) {
            throw new Error(
              `Failed to claim rewards batch ${Math.floor(i / batchSize) + 1}: ${JSON.stringify(claimTxResult.value.err)}`
            );
          }

          console.log(
            `Claimed rewards batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(claimInstructions.length / batchSize)}`
          );
        }
      }

      // Step 4: Update referrer fee BPS (separate transaction to guarantee order)
      const updateFeeIx =
        await solanaAdmin.proxyStakingApi.updateReferrerFeeBpsInstruction(
          walletContext.publicKey,
          programsContext.proxyOwner,
          walletContext.publicKey, // payer
          programsContext.stakingMint,
          programsContext.rewardsMint,
          referrerPubkey,
          referralFeeBPSConverted
        );

      const updateTransaction = new Transaction().add(updateFeeIx);
      const updateTxResult = await sendTransaction(
        connection,
        updateTransaction,
        walletContext
      );

      if (updateTxResult.value.err) {
        throw new Error(
          `Failed to update referral fee bps: ${JSON.stringify(updateTxResult.value.err)}`
        );
      }

      // Reset form
      setReferralFeeBps("");
      setReferrerAddress("");
      setReferralsCount(0);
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
      <h2 className="text-lg font-bold mb-4">Update Referrer Fee BPS</h2>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="referrer-address" className="text-sm opacity-70">
            Referrer Address
          </label>
          <div className="flex gap-2">
            <input
              id="referrer-address"
              type="text"
              placeholder="Enter referrer wallet address"
              value={referrerAddress}
              onChange={(e) => setReferrerAddress(e.target.value)}
              className="flex-1 p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
            />
            <button
              onClick={handleLoadReferrals}
              disabled={isLoadingReferrals || !referrerAddress}
              className="px-3 py-2 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent hover:bg-black/[.05] dark:hover:bg-white/[.06] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoadingReferrals ? "Loading..." : "Load"}
            </button>
          </div>
          {referralsCount > 0 && (
            <span className="text-xs text-green-600 dark:text-green-400">
              Found {referralsCount} referrals. Rewards will be claimed for all
              users before updating fee.
            </span>
          )}
        </div>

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
            !referrerAddress ||
            parseFloat(referralFeeBps) <= 0 ||
            !walletContext.connected ||
            !walletContext.publicKey
          }
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              parseFloat(referralFeeBps) > 0 &&
              walletContext.publicKey &&
              referrerAddress
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isLoading
            ? "Processing..."
            : walletContext.publicKey
              ? referralsCount > 0
                ? `Claim ${referralsCount} Rewards & Update Fee`
                : "Update Referral Fee BPS"
              : "Connect Wallet"}
        </button>

        {isLoading && referralsCount > 0 && (
          <div className="text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 p-2 rounded">
            Processing in batches: claiming rewards for {referralsCount} users
            first, then updating fee rate...
          </div>
        )}
      </div>
    </div>
  );
};

export default UpdateReferrerFeeBps;
