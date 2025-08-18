"use client";

import { useMemo, useState } from "react";
import MintTokenAmount from "@/modules/solana/admin/token/components/MintTokenAmount";
import SendToken from "@/modules/solana/common/token/components/SendToken";
import UpdateFee from "@/modules/solana/admin/staking/components/UpdateFee";
import UpdateBaseRate from "@/modules/solana/admin/staking/components/UpdateBaseRate";
import { AddressSettings } from "@/modules/solana/common/providers/components/AddressSettings";
import UpdateBonusRate from "@/modules/solana/admin/staking/components/UpdateBonusRate";
import UpdateBonusHoldTime from "@/modules/solana/admin/staking/components/UpdateBonusHoldTime";
import UpdateGlobalReferralFeeBps from "@/modules/solana/admin/staking/components/UpdateGlobalReferralFeeBps";
import UpdateReferrerFeeBps from "@/modules/solana/admin/staking/components/UpdateReferrerFeeBps";
import { PublicKey } from "@solana/web3.js";
import { useSolanaAdmin } from "@/modules/solana/admin/providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import AirdropRequest from "@/modules/solana/admin/airdrop/components/AirdropRequest";
import MintToken from "@/modules/solana/admin/token/components/MintToken";
import InitializeStaking from "@/modules/solana/admin/staking/components/InitializeStaking";

export default function Home() {
  const [activeTab, setActiveTab] = useState("general");
  const solanaAdmin = useSolanaAdmin();
  const programsContext = useProgramsContext();

  // Calculate staking authority PDA
  const stakingAuthorityPDA = useMemo(() => {
    try {
      if (!programsContext.stakingMint || !programsContext.rewardsMint)
        return null;
      const [pda] = solanaAdmin.stakingPdaApi.findAuthorityPDA(
        new PublicKey(programsContext.stakingMint),
        new PublicKey(programsContext.rewardsMint)
      );
      return pda.toBase58();
    } catch (error) {
      console.error("Error calculating authority PDA:", error);
      return null;
    }
  }, [
    programsContext.stakingMint,
    programsContext.rewardsMint,
    solanaAdmin.stakingPdaApi,
  ]);

  return (
    <div className="grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20 font-[family-name:var(--font-geist-sans)]">
      <main className="flex flex-col gap-8 row-start-2 items-center w-full max-w-4xl">
        <div className="flex border-b border-black/[.08] dark:border-white/[.145] mb-4">
          <button
            className={`px-4 py-2 text-sm font-medium ${
              activeTab === "general"
                ? "border-b-2 border-foreground -mb-px"
                : "text-gray-500"
            }`}
            onClick={() => setActiveTab("general")}
          >
            General
          </button>

          <button
            className={`px-4 py-2 text-sm font-medium ${
              activeTab === "staking"
                ? "border-b-2 border-foreground -mb-px"
                : "text-gray-500"
            }`}
            onClick={() => setActiveTab("staking")}
          >
            Staking
          </button>
        </div>

        {activeTab == "general" ? (
          <>
            <AddressSettings />

            <AirdropRequest />
            <MintToken />
            <MintTokenAmount />
            <SendToken />
          </>
        ) : (
          <></>
        )}

        {activeTab == "staking" ? (
          <>
            {/* Add Authority PDA display at the top */}
            {stakingAuthorityPDA && (
              <div className="flex flex-col gap-2 p-3 bg-black/[.03] dark:bg-white/[.03] rounded-lg">
                <label className="text-sm opacity-70">
                  Staking authority PDA Address
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={stakingAuthorityPDA}
                    className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent font-mono text-sm"
                    onClick={(e) => {
                      e.currentTarget.select();
                      navigator.clipboard.writeText(stakingAuthorityPDA);
                    }}
                  />
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(stakingAuthorityPDA)
                    }
                    className="px-3 py-2 rounded-md bg-black/[.05] dark:bg-white/[.06] hover:bg-black/[.08] dark:hover:bg-white/[.09] transition-colors"
                    title="Copy to clipboard"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}

            <InitializeStaking />
            <UpdateBaseRate />
            <UpdateBonusRate />
            <UpdateBonusHoldTime />
            <UpdateFee />
            <UpdateGlobalReferralFeeBps />
            <UpdateReferrerFeeBps />
          </>
        ) : (
          <></>
        )}
      </main>
    </div>
  );
}
