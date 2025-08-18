"use client";

import { FC, useState, useEffect, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import toast from "react-hot-toast";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";

const StakingWithdraw: FC = () => {
  const [amount, setAmount] = useState<string>("");
  const [maxAmount, setMaxAmount] = useState<string>("0");
  const [withdrawalFee, setWithdrawalFee] = useState<string>("0");
  const [isLoading, setIsLoading] = useState(false);

  const { connection } = useConnection();
  const walletContext = useWallet();
  const programsContext = useProgramsContext();
  const solanaUser = useSolanaUser();

  const fetchWithdrawalFee = useCallback(async () => {
    if (!walletContext.connected || !walletContext.publicKey) return;

    try {
      const [globalStateAddress] = solanaUser.stakingPdaApi.findGlobalStatePDA(
        programsContext.stakingMint,
        programsContext.rewardsMint
      );

      const globalState =
        await solanaUser.stakingProgram.account.globalState.fetch(
          globalStateAddress
        );
      const fee = Number(globalState.feeBasisPoints.toString()) / 1_000;
      setWithdrawalFee(fee.toString());
    } catch (error) {
      console.error("Error fetching withdrawal fee:", error);
    }
  }, [walletContext, solanaUser, programsContext]);

  useEffect(() => {
    const fetchUserStakedAmount = async () => {
      if (!walletContext.connected || !walletContext.publicKey) return;

      try {
        await fetchWithdrawalFee();

        const userInfo = await solanaUser.stakingPdaApi.getUserStakingInfo(
          walletContext.publicKey,
          programsContext.stakingMint,
          programsContext.rewardsMint
        );

        const stakedFormatted = (
          Number(userInfo.stakedAmount) /
          Math.pow(10, programsContext.stakingDecimals)
        ).toFixed(2);
        setMaxAmount(stakedFormatted);
      } catch (error) {
        console.error("Error fetching user staked amount:", error);
      }
    };

    fetchUserStakedAmount();
  }, [
    connection,
    walletContext.publicKey,
    fetchWithdrawalFee,
    solanaUser,
    programsContext,
  ]);

  const handleWithdraw = async () => {
    if (!walletContext.connected || !walletContext.publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (!amount || parsedAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (parsedAmount > parseFloat(maxAmount)) {
      toast.error("Insufficient staked balance");
      return;
    }

    const amountInLamports = new BN(
      parsedAmount * Math.pow(10, programsContext.stakingDecimals)
    );

    setIsLoading(true);
    try {
      const ix = await solanaUser.stakingUserApi.withdrawInstruction(
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint,
        amountInLamports
      );
      const txResult = await sendTransaction(
        connection,
        new Transaction().add(ix),
        walletContext
      );
      if (txResult.value.err) {
        throw new Error(
          `Failed to withdraw tokens: ${JSON.stringify(txResult.value.err)}`
        );
      }
      toast.success(`Successfully withdrawn ${amount} tokens`);

      // Update max amount after withdrawal
      const userInfo = await solanaUser.stakingPdaApi.getUserStakingInfo(
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint
      );
      setMaxAmount(
        (
          Number(userInfo.stakedAmount) /
          Math.pow(10, programsContext.stakingDecimals)
        ).toFixed(2)
      );
      setAmount("");
    } catch (error) {
      console.error("Error withdrawing tokens:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to withdraw tokens"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
        Withdraw Tokens
      </h3>

      <div>
        <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">
          Amount to Withdraw
        </label>
        <div className="relative">
          <input
            type="number"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-3 pr-16 border border-gray-300 dark:border-gray-600 rounded dark:bg-gray-700"
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 text-sm bg-gray-100 dark:bg-gray-600 rounded hover:bg-gray-200 dark:hover:bg-gray-500"
            onClick={() => setAmount(maxAmount)}
          >
            MAX
          </button>
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>Fee: {withdrawalFee}%</span>
          <span>Available: {maxAmount} tokens</span>
        </div>
      </div>

      {/* Fee Warning */}
      {parseFloat(withdrawalFee) > 0 && parseFloat(amount) > 0 && (
        <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded text-sm">
          <div className="text-yellow-800 dark:text-yellow-200">
            Withdrawal Fee: {withdrawalFee}%
            <br />
            You will receive: ~
            {(
              parseFloat(amount) *
              (1 - parseFloat(withdrawalFee) / 100)
            ).toFixed(6)}{" "}
            tokens
          </div>
        </div>
      )}

      <button
        onClick={handleWithdraw}
        disabled={
          isLoading ||
          !amount ||
          parseFloat(amount) <= 0 ||
          parseFloat(amount) > parseFloat(maxAmount) ||
          !walletContext.connected
        }
        className={`w-full py-3 px-4 rounded font-semibold ${
          parseFloat(amount) > 0 &&
          parseFloat(amount) <= parseFloat(maxAmount) &&
          walletContext.connected
            ? "bg-red-600 text-white hover:bg-red-700"
            : "bg-gray-300 text-gray-500 cursor-not-allowed"
        }`}
      >
        {isLoading
          ? "Processing..."
          : walletContext.connected
            ? "Withdraw"
            : "Connect Wallet"}
      </button>
    </div>
  );
};

export default StakingWithdraw;
