"use client";

import { useState } from "react";
import { useProgramsContext } from "./ProgramsContextProvider";

export const AddressSettings = () => {
  const { stakingMint, rewardsMint } =
    useProgramsContext();

  // Local state for input fields
  const [stakingInput, setStakingInput] = useState(stakingMint.toString());
  const [rewardsInput, setRewardsInput] = useState(rewardsMint.toString());

  const truncateAddress = (address: string) => {
    if (!address) return "";
    return `${address.slice(0, 6)}...${address.slice(-6)}`;
  };

  return (
    <>
      <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
        <h3 className="text-lg font-bold mb-4">Solana Address Settings</h3>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-black/[.08] dark:divide-white/[.145]">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Current Address
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  New Address
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[.08] dark:divide-white/[.145]">
              <tr>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium">
                  Staking Mint
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm">
                  {truncateAddress(stakingMint.toString())}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm">
                  <input
                    type="text"
                    value={stakingInput}
                    onChange={(e) => setStakingInput(e.target.value)}
                    className="w-full p-2 border border-black/[.08] dark:border-white/[.145] bg-transparent rounded"
                  />
                </td>
              </tr>
              <tr>
                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium">
                  Rewards Mint
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm">
                  {truncateAddress(rewardsMint.toString())}
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm">
                  <input
                    type="text"
                    value={rewardsInput}
                    onChange={(e) => setRewardsInput(e.target.value)}
                    className="w-full p-2 border border-black/[.08] dark:border-white/[.145] bg-transparent rounded"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
