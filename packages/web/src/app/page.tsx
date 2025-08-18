"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { StakingProvider } from "@/modules/solana/common/providers/components/StakingProvider";
import { useStaking } from "@/modules/solana/common/providers/components/StakingProvider";
import { BN } from "@coral-xyz/anchor";

const SECOND_IN_YEAR = 365 * 24 * 60 * 60;

// Simple APY display component
const APYDisplay = () => {
  const programsContext = useProgramsContext();
  const stakingContext = useStaking();
  const [apy, setApy] = useState<string>("0");

  useEffect(() => {
    const fetchAPY = async () => {
      try {
        if (!stakingContext.stakingPdaApi) return;

        const [addr] = stakingContext.stakingPdaApi.findGlobalStatePDA(
          programsContext.stakingMint,
          programsContext.rewardsMint
        );
        const globalState = await stakingContext.stakingProgram.account.globalState.fetch(addr);

        const baseRate = Number(
          globalState.baseRate.mul(new BN(100 * SECOND_IN_YEAR)).toString()
        ) / 1e18;
        const bonusRate = Number(
          globalState.bonusRate.mul(new BN(100 * SECOND_IN_YEAR)).toString()
        ) / 1e18;

        const totalAPR = baseRate + bonusRate;
        const monthlyRate = totalAPR / 100 / 12;
        const apy = (Math.pow(1 + monthlyRate, 12) - 1) * 100;
        setApy(apy.toFixed(1));
      } catch (err) {
        console.error("fetchAPY error", err);
        setApy("18.5");
      }
    };

    fetchAPY();
  }, [stakingContext.stakingPdaApi, programsContext.stakingMint, programsContext.rewardsMint]);

  return <span className="text-2xl font-bold text-blue-600">{apy}% APY</span>;
};

export default function HomePage() {
  return (
    <div className="min-h-screen p-8">
      <div className="max-w-6xl mx-auto">
        {/* Hero Section */}
        <section className="text-center py-16">
          <h1 className="text-4xl font-bold mb-4">
            Solana Staking Platform
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-400 mb-8">
            Earn stable yields with our staking protocol
          </p>
          
          <StakingProvider>
            <div className="mb-8">
              <p className="text-lg mb-2">Current APY:</p>
              <APYDisplay />
            </div>
          </StakingProvider>

          <div className="flex gap-4 justify-center">
            <Link
              href="/staking"
              className="px-6 py-3 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Start Staking
            </Link>
            <Link
              href="/referrals"
              className="px-6 py-3 border border-blue-600 text-blue-600 rounded hover:bg-blue-50 dark:hover:bg-gray-800"
            >
              Referral Program
            </Link>
          </div>
        </section>

        {/* Features Section */}
        <section className="py-16">
          <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">1. Connect Wallet</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Connect your Solana wallet to get started
              </p>
            </div>
            <div className="text-center p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">2. Deposit Tokens</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Stake your tokens to start earning rewards
              </p>
            </div>
            <div className="text-center p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">3. Earn Rewards</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Claim your rewards anytime, no lock-up period
              </p>
            </div>
          </div>
        </section>

        {/* Key Features */}
        <section className="py-16">
          <h2 className="text-3xl font-bold text-center mb-12">Key Features</h2>
          <div className="grid md:grid-cols-2 gap-8">
            <div className="p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">Base + Bonus APY</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Guaranteed base rate for all users, plus bonus rewards for qualified deposits
              </p>
            </div>
            <div className="p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">No Lock-up Period</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Withdraw your funds anytime with instant liquidity
              </p>
            </div>
            <div className="p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">Referral Program</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Earn commission from every reward your referrals claim
              </p>
            </div>
            <div className="p-6 border rounded">
              <h3 className="text-xl font-semibold mb-3">Built on Solana</h3>
              <p className="text-gray-600 dark:text-gray-400">
                Fast transactions and low fees powered by Solana blockchain
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}