import { FC, useEffect } from "react";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useStaking } from "@/modules/solana/common/providers/components/StakingProvider";
import { BN } from "@coral-xyz/anchor";
import { useWallet } from "@solana/wallet-adapter-react";
import { ReferrerState } from "@staking/sol-chain";
import { useAnimatedPercentage } from "@/modules/common/hooks/useAnimatedValue";

// Component to fetch referral rate
export const ReferralRateProvider: FC<{
  children: (rate: string, apy: string) => React.ReactNode;
}> = ({ children }) => {
  const programsContext = useProgramsContext();
  const stakingContext = useStaking();
  const [referralRate, setReferralRate] = useAnimatedPercentage("20.00");
  const [totalAPY, setTotalAPY] = useAnimatedPercentage("18.0");
  const wallet = useWallet();

  useEffect(() => {
    const fetchRates = async () => {
      try {
        if (
          !wallet ||
          !wallet.connected ||
          !wallet.publicKey ||
          !stakingContext.stakingPdaApi
        )
          return;

        const globalInfo =
          await stakingContext.stakingPdaApi.getGlobalStakingInfo(
            programsContext.stakingMint,
            programsContext.rewardsMint
          );

        let referrerInfo: ReferrerState;
        try {
          referrerInfo =
            await stakingContext.stakingPdaApi.getReferrerStateInfo(
              wallet.publicKey,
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

        // Get APY for example calculation
        const [addr] = stakingContext.stakingPdaApi.findGlobalStatePDA(
          programsContext.stakingMint,
          programsContext.rewardsMint
        );
        const globalState =
          await stakingContext.stakingProgram.account.globalState.fetch(addr);
        const baseRate =
          Number(
            globalState.baseRate
              .mul(new BN(100 * 365 * 24 * 60 * 60))
              .toString()
          ) / 1e18;
        const bonusRate =
          Number(
            globalState.bonusRate
              .mul(new BN(100 * 365 * 24 * 60 * 60))
              .toString()
          ) / 1e18;
        const totalAPR = baseRate + bonusRate;
        const monthlyRate = totalAPR / 100 / 12;
        const apy = (Math.pow(1 + monthlyRate, 12) - 1) * 100;
        setTotalAPY(apy.toFixed(1));
      } catch (err) {
        console.error("Failed to fetch rates:", err);
      }
    };

    fetchRates();
  }, [
    stakingContext.stakingPdaApi,
    programsContext.stakingMint,
    programsContext.rewardsMint,
  ]);

  return <>{children(referralRate, totalAPY)}</>;
};
