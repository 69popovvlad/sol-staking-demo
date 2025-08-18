"use client";

import { FC, useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import toast from "react-hot-toast";
import { PublicKey } from "@solana/web3.js";
import { truncateAddress } from "@/modules/solana/common/utils";
import { useReferralKey } from "@/modules/solana/common/referral/hooks/useReferralKey";
import { BN } from "@coral-xyz/anchor";

const ReferralUserInfo: FC = () => {
  const [refereeCount, setRefereeCount] = useState(0);
  const [referrerAddress, setReferrerAddress] = useState<string | null>(null);
  const [referralRate, setReferralRate] = useState<string>("0");
  const { key, loading: keyLoading } = useReferralKey();

  const { connection } = useConnection();
  const walletContext = useWallet();
  const programsContext = useProgramsContext();
  const solanaUser = useSolanaUser();

  const fetchReferralInfo = useCallback(async () => {
    if (!connection || !walletContext.connected || !walletContext.publicKey) {
      return;
    }

    try {
      // Get referral rate
      const globalInfo = await solanaUser.stakingPdaApi.getGlobalStakingInfo(
        programsContext.stakingMint,
        programsContext.rewardsMint
      );

      let referrerInfo;
      try {
        referrerInfo = await solanaUser.stakingPdaApi.getReferrerStateInfo(
          walletContext.publicKey,
          programsContext.stakingMint,
          programsContext.rewardsMint
        );
      } catch {
        referrerInfo = {
          feeBps: globalInfo.referralFeeBps,
          referralsCount: 0,
          totalClaimed: new BN(0),
        };
      }

      const rate = (Number(referrerInfo.feeBps) / 100).toFixed(2);
      setReferralRate(rate);

      // Get referee list
      const referrals = await solanaUser.stakingPdaApi.getAllReferrals(
        walletContext.publicKey
      );
      setRefereeCount(referrals.length);

      // Get user's referrer
      const userInfo = await solanaUser.stakingPdaApi.getUserStakingInfo(
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint
      );
      const hasReferrer =
        userInfo.referrer && userInfo.referrer != PublicKey.default.toBase58();
      setReferrerAddress(hasReferrer ? userInfo.referrer : null);
    } catch (error) {
      console.error("Error fetching referral info:", error);
    }
  }, [connection, walletContext, programsContext, solanaUser]);

  useEffect(() => {
    fetchReferralInfo();
    const intervalId = setInterval(fetchReferralInfo, 5_000);
    return () => clearInterval(intervalId);
  }, [fetchReferralInfo]);

  const referralLink = useMemo(() => {
    if (keyLoading || !key || typeof window === "undefined")
      return "Loading...";
    const base = window.location.origin;
    return `${base}?ref=${key}`;
  }, [key, keyLoading]);

  const copyLink = () => {
    navigator.clipboard
      .writeText(referralLink)
      .then(() => toast.success("Referral link copied!"))
      .catch(() => toast.error("Unable to copy link"));
  };

  if (!walletContext.connected) {
    return (
      <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600 text-center">
        <h2 className="text-2xl font-bold mb-4">Connect Your Wallet</h2>
        <p className="text-gray-600 dark:text-gray-400">
          Connect your wallet to access your referral dashboard
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
      <h2 className="text-2xl font-bold mb-6">Your Referral Info</h2>

      <div className="space-y-4">
        {/* Commission Rate */}
        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-800">
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
            Commission Rate
          </div>
          <div className="text-2xl font-bold">{referralRate}%</div>
          <div className="text-xs text-gray-500">
            From every reward your referrals claim
          </div>
        </div>

        {/* Referral Link */}
        <div>
          <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">
            Your Referral Link
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={referralLink}
              readOnly
              className="flex-1 p-3 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 font-mono text-sm"
            />
            <button
              onClick={copyLink}
              disabled={keyLoading}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400"
            >
              Copy
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4">
          <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Your Referrals
            </div>
            <div className="text-xl font-bold">{refereeCount}</div>
          </div>
          <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Your Referrer
            </div>
            <div className="text-xl font-bold">
              {referrerAddress ? truncateAddress(referrerAddress, 6) : "None"}
            </div>
          </div>
        </div>

        {/* How It Works */}
        <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
          <h3 className="font-semibold mb-3">How It Works</h3>
          <ol className="list-decimal list-inside space-y-2 text-sm text-gray-600 dark:text-gray-400">
            <li>Share your referral link with friends</li>
            <li>They start staking using your link</li>
            <li>You earn {referralRate}% commission from their rewards</li>
            <li>Claim your commission anytime</li>
          </ol>
        </div>
      </div>
    </div>
  );
};

export default ReferralUserInfo;
