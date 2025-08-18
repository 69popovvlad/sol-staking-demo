"use client";

import { FC } from "react";
import StakingInfo from "./StakingInfo";
import StakingUserInfo from "./StakingUserInfo";
import StakingActions from "./StakingActions";

const StakingDashboard: FC = () => {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header */}
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-4 text-gray-900 dark:text-white">
              Staking Dashboard
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Manage your staking positions and earn rewards
            </p>
          </div>

          {/* Global Staking Information */}
          <StakingInfo />

          {/* User Information and Actions Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <StakingUserInfo />
            <StakingActions />
          </div>
        </div>
      </div>
    </div>
  );
};

export default StakingDashboard;
