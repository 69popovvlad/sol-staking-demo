"use client";

import { FC, useState } from "react";
import StakingDeposit from "./StakingDeposit";
import StakingWithdraw from "./StakingWithdraw";

const StakingActions: FC = () => {
  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");

  return (
    <div className="bg-white dark:bg-gray-800 p-6 rounded border border-gray-300 dark:border-gray-600">
      {/* Tab Navigation */}
      <div className="flex border-b border-gray-300 dark:border-gray-600 mb-6">
        <button
          className={`flex-1 py-2 px-4 text-center font-medium ${
            activeTab === "deposit"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-600 dark:text-gray-400"
          }`}
          onClick={() => setActiveTab("deposit")}
        >
          Deposit
        </button>
        <button
          className={`flex-1 py-2 px-4 text-center font-medium ${
            activeTab === "withdraw"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-gray-600 dark:text-gray-400"
          }`}
          onClick={() => setActiveTab("withdraw")}
        >
          Withdraw
        </button>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === "deposit" ? <StakingDeposit /> : <StakingWithdraw />}
      </div>
    </div>
  );
};

export default StakingActions;
