"use client";

import { FC, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import { formatToken } from "@/modules/solana/common/utils";

const SECOND_IN_DAY = 24 * 60 * 60;

const StakingInfo: FC = () => {
  const { connection } = useConnection();
  const walletContext = useWallet();
  const programsContext = useProgramsContext();
  const solanaUser = useSolanaUser();

  const [totalStaked, setTotalStaked] = useState<string>("0");
  const [baseRate, setBaseRate] = useState<number>(0);
  const [bonusRate, setBonusRate] = useState<number>(0);
  const [bonusHoldAmount, setBonusHoldAmount] = useState<string>("0");
  const [bonusHoldTime, setBonusHoldTime] = useState<string>("0");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!walletContext.connected || !walletContext.publicKey) return;

    const fetchStakingInfo = async () => {
      if (!solanaUser.stakingPdaApi) return;

      try {
        const [globalStateAddress] =
          solanaUser.stakingPdaApi.findGlobalStatePDA(
            programsContext.stakingMint,
            programsContext.rewardsMint
          );

        const globalState =
          await solanaUser.stakingProgram.account.globalState.fetch(
            globalStateAddress
          );

        // Convert rates to percentage per day
        const baseRatePerDay =
          Number(
            globalState.baseRate.mul(new BN(SECOND_IN_DAY * 100)).toString()
          ) / 1e18;
        const bonusRatePerDay =
          Number(
            globalState.bonusRate.mul(new BN(SECOND_IN_DAY * 100)).toString()
          ) / 1e18;

        const bonusHoldAmountFormatted = (
          globalState.bonusTargetAmount.toNumber() /
          Math.pow(10, programsContext.stakingDecimals)
        ).toFixed(2);
        const bonusHoldTimeInDay = (
          globalState.bonusTargetTimeDiff / SECOND_IN_DAY
        ).toFixed(2);

        setTotalStaked(
          formatToken(
            globalState.totalStaked.toString(),
            programsContext.stakingDecimals,
            2
          )
        );
        setBaseRate(baseRatePerDay);
        setBonusRate(bonusRatePerDay);
        setBonusHoldAmount(bonusHoldAmountFormatted);
        setBonusHoldTime(bonusHoldTimeInDay);
      } catch (error) {
        console.error("Error fetching staking info:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchStakingInfo();
    const intervalId = setInterval(fetchStakingInfo, 10_000);
    return () => clearInterval(intervalId);
  }, [
    connection,
    walletContext.connected,
    walletContext.publicKey,
    programsContext,
    solanaUser,
  ]);

  function calculateAPY(dailyRate: number) {
    const apr = (dailyRate / 100) * 365;
    const monthly = apr / 12;
    const apy = Math.pow(1 + monthly, 12) - 1;
    return (apy * 100).toFixed(1);
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
        <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-white">
          Staking Overview
        </h2>
        <p className="text-gray-600 dark:text-gray-400">Loading...</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
      <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-white">
        Staking Overview
      </h2>

      <div className="space-y-6">
        {/* APY Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 border border-gray-300 dark:border-gray-600 rounded">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              Base APY
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {calculateAPY(baseRate)}%
            </div>
            <div className="text-xs text-gray-500">
              {baseRate.toFixed(4)}% per day
            </div>
          </div>

          <div className="p-4 border border-gray-300 dark:border-gray-600 rounded">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              Bonus APY
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              +{calculateAPY(bonusRate)}%
            </div>
            <div className="text-xs text-gray-500">
              {bonusRate.toFixed(4)}% per day
            </div>
          </div>

          <div className="p-4 border border-gray-300 dark:border-gray-600 rounded">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              Total APY
            </div>
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">
              {calculateAPY(baseRate + bonusRate)}%
            </div>
            <div className="text-xs text-gray-500">
              {(baseRate + bonusRate).toFixed(4)}% per day
            </div>
          </div>
        </div>

        {/* Bonus Requirements */}
        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-800">
          <h4 className="font-semibold mb-3 text-gray-900 dark:text-white">
            Bonus APY Requirements
          </h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-600 dark:text-gray-400">
                Minimum Amount:{" "}
              </span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {bonusHoldAmount} tokens
              </span>
            </div>
            <div>
              <span className="text-gray-600 dark:text-gray-400">
                Hold Duration:{" "}
              </span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {bonusHoldTime} day{parseFloat(bonusHoldTime) > 1 ? "s" : ""}
              </span>
            </div>
          </div>
        </div>

        {/* TVL */}
        <div className="p-4 border border-gray-300 dark:border-gray-600 rounded">
          <div className="flex justify-between items-center">
            <span className="text-gray-600 dark:text-gray-400">
              Total Value Locked
            </span>
            <span className="text-xl font-bold text-gray-900 dark:text-white">
              {totalStaked} tokens
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StakingInfo;
