"use client";

import { FC, ReactNode } from "react";

import { usePersistReferralCode } from "@/modules/solana/common/referral/hooks/usePersistReferralCode";

interface ReferralProviderProps {
  children: ReactNode;
}

export const ReferralProvider: FC<ReferralProviderProps> = ({ children }) => {
  usePersistReferralCode();

  return <>{children}</>;
};
