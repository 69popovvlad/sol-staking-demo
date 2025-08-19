"use client";

import { FC, useState, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import toast from "react-hot-toast";
import { Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import { addAtaCreationIfNeeded } from "@/modules/solana/common/token/utils";
import { getAssociatedTokenAddress } from "@solana/spl-token";

/** Convert human-readable amount to base units BN safely (no float). */
function toBaseUnits(amountStr: string, decimals: number): BN {
  // Trim and basic normalization
  const s = amountStr.trim();
  if (!s) return new BN(0);
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error("Invalid number");

  const [intPart, fracPartRaw = ""] = s.split(".");
  if (fracPartRaw.length > decimals) {
    // Cut extra fractional digits instead of rounding (on-chain logic is in base units)
    const cut = fracPartRaw.slice(0, decimals);
    const baseStr = intPart + cut.padEnd(decimals, "0");
    return new BN(baseStr || "0");
  } else {
    const baseStr = intPart + fracPartRaw.padEnd(decimals, "0");
    return new BN(baseStr || "0");
  }
}

const StakingFaucet: FC = () => {
  const [amount, setAmount] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  const { connection } = useConnection();
  const wallet = useWallet();
  const programs = useProgramsContext();
  const solanaUser = useSolanaUser();

  // Optional: precompute cap in base units (200 * 10^decimals)
  const capBaseUnits = (() => {
    try {
      const pow = new BN(10).pow(new BN(programs.stakingDecimals));
      return pow.mul(new BN(200));
    } catch {
      return new BN(0);
    }
  })();

  const handleFaucet = useCallback(async () => {
    if (!wallet.connected || !wallet.publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    if (!amount) {
      toast.error("Enter a valid amount");
      return;
    }

    // Parse input amount to base units BN
    let baseUnits: BN;
    try {
      baseUnits = toBaseUnits(amount, programs.stakingDecimals);
    } catch (e) {
      console.error(e);
      toast.error("Invalid amount format");
      return;
    }

    if (baseUnits.lte(new BN(0))) {
      toast.error("Amount must be greater than zero");
      return;
    }

    // Enforce ≤ 200 tokens
    if (baseUnits.gt(capBaseUnits)) {
      toast.error("You can faucet no more than 200 tokens at once");
      return;
    }

    setIsLoading(true);
    try {
      const transaction = new Transaction();

      const ix = await solanaUser.stakingUserApi.faucetInstruction(
        wallet.publicKey,
        programs.stakingMint,
        programs.rewardsMint,
        baseUnits
      );

      // Get the associated token account
      const walletAta = await getAssociatedTokenAddress(
        programs.stakingMint,
        wallet.publicKey
      );

      await addAtaCreationIfNeeded(
        transaction,
        connection,
        wallet.publicKey,
        walletAta,
        wallet.publicKey,
        programs.stakingMint
      );

      await sendTransaction(connection, transaction.add(ix), wallet);
      toast.success(`Faucet sent: ${amount} tokens`);
      setAmount("");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Faucet failed");
    } finally {
      setIsLoading(false);
    }
  }, [
    amount,
    wallet.connected,
    wallet.publicKey,
    programs.stakingDecimals,
    programs.stakingMint,
    programs.rewardsMint,
    capBaseUnits,
    connection,
    solanaUser.stakingUserApi,
  ]);

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
        Faucet Tokens
      </h3>

      <div>
        <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">
          Amount to receive (≤ 200)
        </label>
        <div className="relative">
          <input
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full p-3 pr-16 border border-gray-300 dark:border-gray-600 rounded dark:bg-gray-700"
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 text-sm bg-gray-100 dark:bg-gray-600 rounded hover:bg-gray-200 dark:hover:bg-gray-500"
            onClick={() => setAmount("200")}
          >
            MAX
          </button>
        </div>
        <div className="text-xs text-gray-500 mt-1">
          Hard cap: 200 tokens per call
        </div>
      </div>

      <button
        onClick={handleFaucet}
        disabled={
          isLoading || !amount || !wallet.connected || Number(amount) <= 0
        }
        className={`w-full py-3 px-4 rounded font-semibold ${
          Number(amount) > 0 && wallet.connected
            ? "bg-emerald-600 text-white hover:bg-emerald-700"
            : "bg-gray-300 text-gray-500 cursor-not-allowed"
        }`}
      >
        {isLoading
          ? "Processing..."
          : wallet.connected
            ? "Request Faucet"
            : "Connect Wallet"}
      </button>
    </div>
  );
};

export default StakingFaucet;
