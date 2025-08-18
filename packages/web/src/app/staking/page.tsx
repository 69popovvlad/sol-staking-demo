"use client";

import dynamic from "next/dynamic";

// Dynamically import StakingDashboard to disable SSR
const StakingDashboard = dynamic(
  () => import("../../modules/solana/user/staking/components/StakingDashboard"),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen bg-white dark:bg-black">
        <div className="flex items-center justify-center min-h-screen px-6">
          <div className="text-center">
            <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded flex items-center justify-center mx-auto mb-6 border border-gray-300 dark:border-gray-600">
              <div className="w-8 h-8 border-2 border-gray-300 border-t-gray-600 dark:border-gray-600 dark:border-t-gray-300 rounded-full animate-spin"></div>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
              Loading Staking Dashboard
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Preparing your staking interface...
            </p>
          </div>
        </div>
      </div>
    ),
  }
);

export default function StakingPage() {
  return <StakingDashboard />;
}
