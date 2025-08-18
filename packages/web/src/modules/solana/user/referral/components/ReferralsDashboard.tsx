"use client";

import { FC, useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaUser } from "@user/providers/components/SolanaUserProvider";
import toast from "react-hot-toast";
import { BN } from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { formatToken } from "@/modules/solana/common/utils";

const ReferralsDashboard: FC = () => {
  const { connection } = useConnection();
  const wallet = useWallet();
  const programs = useProgramsContext();
  const solanaUser = useSolanaUser();

  const [feeBps, setFeeBps] = useState(0);
  const [referrals, setReferrals] = useState<string[]>([]);
  const [pendingMap, setPendingMap] = useState<Record<string, BN>>({});
  const [txnSending, setTxnSending] = useState(false);

  const rewardsDecimals = programs.rewardsDecimals;
  const feePercentString = useMemo(
    () => `${(feeBps / 100).toFixed(2)}%`,
    [feeBps]
  );

  const refreshData = useCallback(async () => {
    if (!connection || !wallet.publicKey) return;

    try {
      // Get fee rate
      const globalInfo = await solanaUser.stakingPdaApi.getGlobalStakingInfo(
        programs.stakingMint,
        programs.rewardsMint
      );

      let referrerInfo;
      try {
        referrerInfo = await solanaUser.stakingPdaApi.getReferrerStateInfo(
          wallet.publicKey,
          programs.stakingMint,
          programs.rewardsMint
        );
      } catch {
        referrerInfo = {
          feeBps: globalInfo.referralFeeBps,
          referralsCount: 0,
          totalClaimed: new BN(0),
        };
      }

      const rate = Number(referrerInfo.feeBps);
      setFeeBps(rate);

      // Get referrals
      const referralsPubkeys = await solanaUser.stakingPdaApi.getAllReferrals(
        wallet.publicKey
      );
      setReferrals(referralsPubkeys);

      // Get pending rewards for each referral
      const infos = await Promise.all(
        referralsPubkeys.map((addr) =>
          solanaUser.stakingPdaApi.getUserStakingInfo(
            new PublicKey(addr),
            programs.stakingMint,
            programs.rewardsMint
          )
        )
      );

      const tmpMap: Record<string, BN> = {};
      infos.forEach((info, idx) => {
        const basePending = new BN(info.calculatedBasePendingRewards);
        const bonusPending = new BN(info.calculatedBonusPendingRewards);
        const totalPending = basePending.add(bonusPending);
        const gross = totalPending.muln(feeBps).divn(10_000);
        const already = new BN(info.referrerAlreadyClaimed);
        const claimable = BN.max(new BN(0), gross.sub(already));
        tmpMap[referralsPubkeys[idx]] = claimable;
      });
      setPendingMap(tmpMap);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load referral data");
    }
  }, [connection, wallet.publicKey, programs, solanaUser, feeBps]);

  useEffect(() => {
    refreshData();
    const id = setInterval(refreshData, 10_000);
    return () => clearInterval(id);
  }, [refreshData]);

  const handleClaimOne = async (userAddr: string) => {
    if (!connection || !wallet.publicKey) return;
    const amount = pendingMap[userAddr];
    if (!amount || amount.isZero()) {
      toast.error("Nothing to claim for this referral");
      return;
    }

    setTxnSending(true);
    try {
      const ix = await solanaUser.stakingUserApi.claimReferrerInstruction(
        wallet.publicKey,
        new PublicKey(userAddr),
        programs.stakingMint,
        programs.rewardsMint
      );
      const tx = new Transaction().add(ix);
      const result = await sendTransaction(connection, tx, wallet);
      if (result.value.err) throw new Error(JSON.stringify(result.value.err));
      toast.success("Claim successful");
      await refreshData();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Claim failed");
    } finally {
      setTxnSending(false);
    }
  };

  const handleClaimAll = async () => {
    if (!connection || !wallet.publicKey) return;
    const claimableTotal = Object.values(pendingMap).reduce(
      (acc, v) => acc.add(v),
      new BN(0)
    );
    if (claimableTotal.isZero()) {
      toast.error("Nothing to claim");
      return;
    }

    setTxnSending(true);
    try {
      const tx = new Transaction();
      for (const referral of referrals) {
        const claimable = pendingMap[referral];
        if (!claimable || claimable.isZero()) continue;
        const ix = await solanaUser.stakingUserApi.claimReferrerInstruction(
          wallet.publicKey,
          new PublicKey(referral),
          programs.stakingMint,
          programs.rewardsMint
        );
        tx.add(ix);
      }
      const res = await sendTransaction(connection, tx, wallet);
      if (res.value.err) throw new Error(JSON.stringify(res.value.err));
      toast.success("Claim all successful");
      await refreshData();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Claim all failed");
    } finally {
      setTxnSending(false);
    }
  };

  const totalClaimable = useMemo(() => {
    const sum = Object.values(pendingMap).reduce(
      (acc, v) => acc.add(v),
      new BN(0)
    );
    return formatToken(sum.toString(), rewardsDecimals, 2);
  }, [pendingMap, rewardsDecimals]);

  const formatAmount = (amount: BN) =>
    formatToken(amount.toString(), rewardsDecimals);

  return (
    <div className="space-y-8">
      {/* Summary */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
        <h2 className="text-2xl font-bold mb-6">Referral Earnings</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded border border-green-200 dark:border-green-800">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              Total Claimable
            </div>
            <div className="text-2xl font-bold">{totalClaimable} tokens</div>
            <div className="text-xs text-gray-500">
              Commission rate: {feePercentString}
            </div>
          </div>

          <div className="p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
              Total Referrals
            </div>
            <div className="text-2xl font-bold">{referrals.length}</div>
            <div className="text-xs text-gray-500">
              Active earners:{" "}
              {
                referrals.filter(
                  (addr) => pendingMap[addr] && !pendingMap[addr].isZero()
                ).length
              }
            </div>
          </div>
        </div>

        <button
          onClick={handleClaimAll}
          disabled={txnSending || totalClaimable === "0"}
          className={`w-full py-3 px-4 rounded font-semibold ${
            totalClaimable !== "0" && !txnSending
              ? "bg-green-600 text-white hover:bg-green-700"
              : "bg-gray-300 text-gray-500 cursor-not-allowed"
          }`}
        >
          {txnSending ? "Processing..." : "Claim All Rewards"}
        </button>
      </div>

      {/* Referrals Table */}
      {referrals.length > 0 ? (
        <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
          <h3 className="text-lg font-semibold mb-4">Individual Referrals</h3>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-300 dark:border-gray-600">
                  <th className="text-left py-3 px-2 text-sm text-gray-600 dark:text-gray-400">
                    Referral Address
                  </th>
                  <th className="text-right py-3 px-2 text-sm text-gray-600 dark:text-gray-400">
                    Claimable Amount
                  </th>
                  <th className="text-center py-3 px-2 text-sm text-gray-600 dark:text-gray-400">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {referrals.map((addr) => {
                  const pending = pendingMap[addr];
                  const formatted = pending ? formatAmount(pending) : "...";
                  const hasRewards = pending && !pending.isZero();

                  return (
                    <tr
                      key={addr}
                      className="border-b border-gray-300 dark:border-gray-600"
                    >
                      <td className="py-3 px-2">
                        <span className="font-mono text-sm">
                          {addr.slice(0, 6)}...{addr.slice(-6)}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-mono">
                        {formatted}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <button
                          onClick={() => handleClaimOne(addr)}
                          disabled={txnSending || !pending || pending.isZero()}
                          className={`px-3 py-1 text-sm rounded ${
                            hasRewards && !txnSending
                              ? "bg-blue-600 text-white hover:bg-blue-700"
                              : "bg-gray-300 text-gray-500 cursor-not-allowed"
                          }`}
                        >
                          {hasRewards ? "Claim" : "No rewards"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 p-12 rounded border border-gray-300 dark:border-gray-600 text-center">
          <h3 className="text-xl font-semibold mb-2">No Referrals Yet</h3>
          <p className="text-gray-600 dark:text-gray-400">
            Start sharing your referral link to earn commissions!
          </p>
        </div>
      )}
    </div>
  );
};

export default ReferralsDashboard;
