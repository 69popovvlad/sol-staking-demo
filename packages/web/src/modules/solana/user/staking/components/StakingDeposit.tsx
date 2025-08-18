"use client";

import { FC, useEffect, useState, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { checkTokenBalance } from "@/modules/solana/common/token/utils";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import toast from "react-hot-toast";
import { Transaction, PublicKey } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { useSearchParams } from "next/navigation";

const StakingDeposit: FC = () => {
  const [amount, setAmount] = useState<string>("");
  const [maxAmount, setMaxAmount] = useState<string>("0");
  const [isLoading, setIsLoading] = useState(false);
  const [referrerPK, setReferrerPK] = useState<PublicKey>(PublicKey.default);

  const { connection } = useConnection();
  const wallet = useWallet();
  const programs = useProgramsContext();
  const solanaUser = useSolanaUser();
  const searchParams = useSearchParams();

  // Referrer resolution
  useEffect(() => {
    const resolveReferrer = async () => {
      let referralCode = searchParams.get("ref");

      if (!referralCode && typeof window !== "undefined") {
        referralCode = localStorage.getItem("referral_code");
      }

      const fallback = programs.proxyOwner ?? PublicKey.default.toBase58();

      if (referralCode) {
        try {
          const url = `${process.env.NEXT_PUBLIC_API_BASE}/referral/${referralCode}`;
          const res = await fetch(url);
          const data = await res.json();
          if (data.wallet) {
            setReferrerPK(new PublicKey(data.wallet));
          } else {
            setReferrerPK(new PublicKey(fallback));
          }
        } catch {
          setReferrerPK(new PublicKey(fallback));
        }
      } else {
        setReferrerPK(new PublicKey(fallback));
      }
    };

    resolveReferrer();
  }, [searchParams]);

  // Fetch balance
  const fetchBalance = useCallback(async () => {
    if (!wallet.connected || !wallet.publicKey) return;
    try {
      const bal = await checkTokenBalance(
        connection,
        programs.stakingMint,
        wallet.publicKey
      );
      setMaxAmount(Number(bal).toFixed(2));
    } catch (e) {
      console.error(e);
    }
  }, [connection, programs.stakingMint, wallet]);

  useEffect(() => {
    fetchBalance();
    const id = setInterval(fetchBalance, 10_000);
    return () => clearInterval(id);
  }, [fetchBalance]);

  const handleDeposit = async () => {
    if (!wallet.connected || !wallet.publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    const parsed = parseFloat(amount);
    if (!amount || parsed <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (parsed > parseFloat(maxAmount)) {
      toast.error("Insufficient balance");
      return;
    }

    const lamports = new BN(parsed * Math.pow(10, programs.stakingDecimals));
    setIsLoading(true);

    try {
      const ix = await solanaUser.stakingUserApi.depositInstruction(
        wallet.publicKey,
        programs.stakingMint,
        programs.rewardsMint,
        lamports,
        referrerPK
      );
      await sendTransaction(connection, new Transaction().add(ix), wallet);
      toast.success(`Deposited ${amount} tokens`);
      setAmount("");
      fetchBalance();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Deposit failed");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
        Deposit Tokens
      </h3>

      <div>
        <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">
          Amount to Deposit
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
        <div className="text-xs text-gray-500 mt-1">
          Available: {maxAmount} tokens
        </div>
      </div>

      <button
        onClick={handleDeposit}
        disabled={
          isLoading || !amount || parseFloat(amount) <= 0 || !wallet.connected
        }
        className={`w-full py-3 px-4 rounded font-semibold ${
          parseFloat(amount) > 0 && wallet.connected
            ? "bg-blue-600 text-white hover:bg-blue-700"
            : "bg-gray-300 text-gray-500 cursor-not-allowed"
        }`}
      >
        {isLoading
          ? "Processing..."
          : wallet.connected
            ? "Deposit"
            : "Connect Wallet"}
      </button>
    </div>
  );
};

export default StakingDeposit;
