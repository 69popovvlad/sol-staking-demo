"use client";

import { FC, useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import { getAssociatedTokenAddress } from "@solana/spl-token";
import { Transaction } from "@solana/web3.js";
import { addAtaCreationIfNeeded } from "@/modules/solana/common/token/utils";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import toast from "react-hot-toast";
import { formatDuration } from "@/modules/solana/common/utils/date";
import { BN } from "@coral-xyz/anchor";
import { formatToken } from "@/modules/solana/common/utils";

const StakingUserInfo: FC = () => {
  const { connection } = useConnection();
  const walletContext = useWallet();
  const programsContext = useProgramsContext();
  const solanaUser = useSolanaUser();

  const [userStaked, setUserStaked] = useState<string>("0");
  const [pendingRewards, setPendingRewards] = useState<string>("0");
  const [bonusStartLeftAmount, setBonusStartLeftAmount] = useState<string>("0");
  const [bonusStartLeftTime, setBonusStartLeftTime] = useState<string>("0");
  const [isBonusActivated, setIsBonusActivated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchUserStakingInfo = useCallback(async () => {
    if (!connection || !walletContext.connected || !walletContext.publicKey)
      return;

    setIsLoading(true);

    try {
      const [globalInfo, userInfo] = await Promise.all([
        solanaUser.stakingPdaApi.getGlobalStakingInfo(
          programsContext.stakingMint,
          programsContext.rewardsMint
        ),
        solanaUser.stakingPdaApi.getUserStakingInfo(
          walletContext.publicKey,
          programsContext.stakingMint,
          programsContext.rewardsMint
        ),
      ]);

      const stakedFormatted = formatToken(
        userInfo.stakedAmount,
        programsContext.stakingDecimals,
        2
      );
      const rewardsBg =
        Number(userInfo.calculatedBasePendingRewards) +
        Number(userInfo.calculatedBonusPendingRewards);
      const rewardsFormatted = formatToken(
        rewardsBg.toString(),
        programsContext.rewardsDecimals,
        2
      );

      const userStakedBN = new BN(userInfo.stakedAmount);
      let bonusAmountLeft = globalInfo.bonusTargetAmount.sub(userStakedBN);
      if (bonusAmountLeft.lte(new BN(0))) {
        bonusAmountLeft = new BN(0);
      }

      const bonusStartTime = Math.max(
        Number(userInfo.lastBonusClaimTime),
        Number(userInfo.bonusActivatedTime) +
          Number(globalInfo.bonusTargetTimeDiff)
      );
      const now = Math.floor(new Date().getTime() / 1000);
      let bonusTimeLeft = bonusStartTime - now;
      bonusTimeLeft = bonusTimeLeft <= 0 ? 0 : bonusTimeLeft;

      setUserStaked(stakedFormatted);
      setPendingRewards(rewardsFormatted);
      setBonusStartLeftAmount(
        formatToken(
          bonusAmountLeft.toString(),
          programsContext.stakingDecimals,
          6
        )
      );
      setBonusStartLeftTime(formatDuration(bonusTimeLeft));
      setIsBonusActivated(
        bonusTimeLeft <= 0 && userStakedBN.gte(globalInfo.bonusTargetAmount)
      );
    } catch (error) {
      console.error("Error fetching user staking info:", error);
      toast.error("Failed to fetch staking information");
    } finally {
      setIsLoading(false);
    }
  }, [connection, walletContext, programsContext, solanaUser]);

  useEffect(() => {
    fetchUserStakingInfo();
    const intervalId = setInterval(fetchUserStakingInfo, 5_000);
    return () => clearInterval(intervalId);
  }, [fetchUserStakingInfo]);

  const handleClaimRewards = async () => {
    if (!walletContext.connected || !walletContext.publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    if (parseFloat(pendingRewards) <= 0) {
      toast.error("No rewards available to claim");
      return;
    }

    setIsLoading(true);
    try {
      const userRewardsAta = await getAssociatedTokenAddress(
        programsContext.rewardsMint,
        walletContext.publicKey
      );

      const transaction = new Transaction();
      await addAtaCreationIfNeeded(
        transaction,
        connection,
        walletContext.publicKey,
        userRewardsAta,
        walletContext.publicKey,
        programsContext.rewardsMint
      );

      const claimIx = await solanaUser.stakingUserApi.claimInstruction(
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint
      );
      transaction.add(claimIx);

      const txResult = await sendTransaction(
        connection,
        transaction,
        walletContext
      );
      if (txResult.value.err) {
        throw new Error(
          `Failed to claim rewards: ${JSON.stringify(txResult.value.err)}`
        );
      }
      toast.success("Rewards claimed successfully!");

      await fetchUserStakingInfo();
    } catch (error) {
      console.error("Error claiming rewards:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to claim rewards"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
      <h2 className="text-xl font-bold mb-6 text-gray-900 dark:text-white">
        Your Position
      </h2>

      <div className="space-y-4">
        {/* Staked Amount */}
        <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
            Your Staked Amount
          </div>
          <div className="text-xl font-bold text-gray-900 dark:text-white">
            {userStaked} tokens
          </div>
        </div>

        {/* Pending Rewards */}
        <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
            Pending Rewards
          </div>
          <div className="text-xl font-bold text-gray-900 dark:text-white">
            {pendingRewards} tokens
          </div>
        </div>

        {/* Bonus Status */}
        <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
            Bonus APY Status
          </div>
          {isBonusActivated ? (
            <div className="text-green-600 dark:text-green-400 font-semibold">
              ✓ Bonus Activated
            </div>
          ) : (
            <div className="text-sm text-gray-600 dark:text-gray-300">
              {parseFloat(bonusStartLeftAmount) > 0 && (
                <div>Need {bonusStartLeftAmount} more tokens</div>
              )}
              {bonusStartLeftTime !== "0s" && (
                <div>Hold for {bonusStartLeftTime} more</div>
              )}
            </div>
          )}
        </div>

        {/* Claim Button */}
        <button
          onClick={handleClaimRewards}
          disabled={isLoading || parseFloat(pendingRewards) <= 0}
          className={`w-full py-3 px-4 rounded font-semibold ${
            parseFloat(pendingRewards) > 0
              ? "bg-green-600 text-white hover:bg-green-700"
              : "bg-gray-300 text-gray-500 cursor-not-allowed"
          }`}
        >
          {isLoading ? "Processing..." : "Claim Rewards"}
        </button>
      </div>
    </div>
  );
};

export default StakingUserInfo;
