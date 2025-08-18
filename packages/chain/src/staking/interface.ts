import { PublicKey } from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";

// Global state interface
export interface GlobalStakingInfo {
  admin: PublicKey;
  stakingMint: PublicKey;
  rewardsMint: PublicKey;
  totalStaked: BN;
  baseRate: BN;
  bonusRate: BN;
  lastUpdate: BN;
  baseAccumulatedPerShare: BN;
  bonusAccumulatedPerShare: BN;
  feeBasisPoints: BN;
  currentChunkId: number;
  bonusTargetAmount: BN;
  bonusTargetTimeDiff: number;
  referralFeeBps: number;
  pad: number;
}

// User state interface
export interface UserState {
  stakedAmount: BN;
  rewardDebt: BN;
  accumulatedBase: BN;
  accumulatedBonus: BN;
  bonusActivatedTime: BN;
  referrer: PublicKey;
}

// User staking info interface
export interface UserStakingInfo {
  stakedAmount: string;
  rewardDebt: string;
  accumulatedBase: string;
  accumulatedBonus: string;
  bonusActivatedTime: string;
  lastBonusClaimTime: string;
  referrer: string;
  referrerAlreadyClaimed: string;
  calculatedBasePendingRewards: string;
  calculatedBonusPendingRewards: string;
}

export interface Checkpoints {
  bump: number;
  chunkId: number;
  currentCount: number;
  pad: number[];

  checkpoints: RawCheckpoint[];
}

export interface RawCheckpoint {
  timestamp: BN;
  percentage: BN;
  accumulatedPerToken: BN;
}

export interface ReferrerState {
  feeBps: number;
  referralsCount: number;
  totalClaimed: BN;
}
