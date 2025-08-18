import { FC, ReactNode } from "react";
import { TrendingUp, Percent } from "lucide-react";
import { StakingProvider } from "@/modules/solana/common/providers/components/StakingProvider";
import { ReferralRateProvider } from "./ReferralRateProvider";

interface ReferralProgramSectionProps {
  children: ReactNode;
}

const ReferralProgramInfo: FC<ReferralProgramSectionProps> = (
  props: ReferralProgramSectionProps
) => {
  return (
    <StakingProvider>
      <ReferralRateProvider>
        {(referralRate) => (
          <div className="container mx-auto">
            <div className="max-w-6xl mx-auto">
              {/* Header */}
              <div className="text-center mb-16">
                <div className="inline-block mb-6">
                  <span className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider bg-blue-50 dark:bg-blue-900/20 px-4 py-2 rounded border border-blue-200 dark:border-blue-800">
                    Earn More
                  </span>
                </div>
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-900 dark:text-white mb-6 leading-tight">
                  Referral Program
                  <span className="text-blue-600 dark:text-blue-400">
                    {" "}
                    Passive Income
                  </span>
                </h2>
                <p className="text-lg md:text-xl text-gray-600 dark:text-gray-300 max-w-3xl mx-auto leading-relaxed">
                  Turn your network into a revenue stream. Earn {referralRate}%
                  commission from every reward your referrals claim -
                  automatically and forever.
                </p>
              </div>

              {/* Main Content */}
              <div className="bg-white dark:bg-gray-800 p-8 md:p-12 rounded border border-gray-300 dark:border-gray-600">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                  {/* Left: Benefits */}
                  <div className="space-y-8">
                    {/* How It Works */}
                    <div className="space-y-6">
                      <div className="space-y-4">
                        <div className="flex items-start gap-4 p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
                          <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/50 rounded flex items-center justify-center flex-shrink-0 mt-1">
                            <span className="text-blue-600 dark:text-blue-400 font-bold text-lg">
                              1
                            </span>
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white mb-1">
                              Share Your Link
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                              Get your unique referral link and share it with
                              friends, family, or your community
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-4 p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
                          <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/50 rounded flex items-center justify-center flex-shrink-0 mt-1">
                            <span className="text-blue-600 dark:text-blue-400 font-bold text-lg">
                              2
                            </span>
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white mb-1">
                              Friends Start Staking
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                              When they join and start earning staking rewards,
                              you automatically earn too
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-4 p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600">
                          <div className="w-8 h-8 bg-green-100 dark:bg-green-900/50 rounded flex items-center justify-center flex-shrink-0 mt-1">
                            <span className="text-green-600 dark:text-green-400 font-bold text-lg">
                              3
                            </span>
                          </div>
                          <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white mb-1">
                              Earn {referralRate}% Commission
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                              Collect {referralRate}% from every reward they
                              claim - paid instantly to your wallet
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Key Benefits */}
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-6 rounded border border-blue-200 dark:border-blue-800">
                      <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        Why Our Referral Program?
                      </h4>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-1.5 bg-blue-600 dark:bg-blue-400 rounded-full"></div>
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            <strong className="text-blue-600 dark:text-blue-400">
                              No limits
                            </strong>{" "}
                            - Invite unlimited friends
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-1.5 bg-blue-600 dark:bg-blue-400 rounded-full"></div>
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            <strong className="text-blue-600 dark:text-blue-400">
                              Lifetime earnings
                            </strong>{" "}
                            - Commission never expires
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-1.5 bg-green-600 dark:bg-green-400 rounded-full"></div>
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            <strong className="text-green-600 dark:text-green-400">
                              Instant payouts
                            </strong>{" "}
                            - Automatic commission distribution
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-1.5 bg-blue-600 dark:bg-blue-400 rounded-full"></div>
                          <span className="text-sm text-gray-700 dark:text-gray-300">
                            <strong className="text-blue-600 dark:text-blue-400">
                              Easy tracking
                            </strong>{" "}
                            - Real-time dashboard
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Stats & CTA */}
                  <div className="space-y-8">
                    {/* Commission Rate Highlight */}
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-8 rounded border border-blue-200 dark:border-blue-800 text-center">
                      <div className="w-16 h-16 bg-blue-100 dark:bg-blue-800 rounded flex items-center justify-center mx-auto mb-4">
                        <Percent className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                      </div>
                      <h3 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
                        {referralRate}%
                      </h3>
                      <p className="text-blue-600 dark:text-blue-400 font-medium mb-4">
                        Commission Rate
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        From every reward your referrals claim. Higher than most
                        DeFi platforms!
                      </p>
                    </div>

                    {props.children}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </ReferralRateProvider>
    </StakingProvider>
  );
};

export default ReferralProgramInfo;
