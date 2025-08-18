"use client";

import ReferralUserInfo from "@/modules/solana/user/referral/components/ReferralUserInfo";
import ReferralsDashboard from "@/modules/solana/user/referral/components/ReferralsDashboard";

export default function ReferralsPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header */}
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-4">Referral Program</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Earn commission from your referrals
            </p>
          </div>

          {/* Referral Info */}
          <ReferralUserInfo />

          {/* Referral Dashboard */}
          <ReferralsDashboard />
        </div>
      </div>
    </div>
  );
}