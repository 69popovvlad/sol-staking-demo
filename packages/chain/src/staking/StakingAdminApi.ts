import { Program, AnchorProvider, BN } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { StakingPdaApi } from "./StakingPdaApi";
import { Staking } from "../../target/types/staking";
import { StakingIDL } from "../index";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { TransactionInstruction } from "@solana/web3.js";
import { getLastChunksMetas } from "./common";

export class StakingAdminApi {
  private program: Program<Staking>;
  private provider: AnchorProvider;
  private pdaApi: StakingPdaApi;

  constructor(provider: AnchorProvider, program?: Program<Staking>) {
    this.provider = provider;
    this.program =
      program ?? new Program<Staking>(StakingIDL as Staking, provider);

    this.pdaApi = new StakingPdaApi(provider, this.program);
  }

  async initializeInstruction(
    admin: PublicKey,
    payer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    initialBaseRate: BN,
    initialBonusRate: BN,
    initialBonusTargetAmount: BN,
    initialBonusTargetTimeDiff: number,
    initialFee: BN,
    initialReferralFeeBps: number
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthority] = this.pdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const [currentChunk] = this.pdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      0
    );

    return this.program.methods
      .initialize(
        initialBaseRate,
        initialBonusRate,
        initialBonusTargetAmount,
        initialBonusTargetTimeDiff,
        initialFee,
        initialReferralFeeBps
      )
      .accounts({
        admin,
        payer,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        stakingMint,
        rewardsMint,
        currentChunk,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Update base rate (admin only)
   */
  async updateBaseRateInstruction(
    admin: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newRate: BN
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    return this.program.methods
      .updateBaseRate(newRate)
      .accounts({
        admin,
        //@ts-expect-error TS-2353
        globalState,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Update bonus rate (admin only)
   */
  async updateBonusRateInstruction(
    admin: PublicKey,
    payer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newRate: BN
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const globalStateInfo = await this.pdaApi.getGlobalStakingInfo(
      stakingMint,
      rewardsMint
    );
    const [currentChunk] = this.pdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      globalStateInfo.currentChunkId
    );
    const [nextChunk] = this.pdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      ++globalStateInfo.currentChunkId
    );

    return this.program.methods
      .updateBonusRate(newRate)
      .accounts({
        admin,
        payer,
        //@ts-expect-error TS-2353
        globalState,
        currentChunk,
        nextChunk,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Update base rate (admin only)
   */
  async updateBonusTimeDiffInstruction(
    admin: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newTimeDiff: number
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    return this.program.methods
      .updateBonusTimeDiff(newTimeDiff)
      .accounts({
        admin,
        //@ts-expect-error TS-2353
        globalState,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Update global referral fee bps (admin only)
   */
  async updateGlobalReferralFeeBpsInstruction(
    admin: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newBps: number
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    return this.program.methods
      .updateGlobalReferralFeeBps(newBps)
      .accounts({
        admin,
        //@ts-expect-error TS-2353
        globalState,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Update referral fee bps (admin only)
   */
  async updateReferralFeeBpsInstruction(
    admin: PublicKey,
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newBps: number
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const userInfo = await this.pdaApi.getUserStakingInfo(
      user,
      stakingMint,
      rewardsMint
    );

    const referrer = new PublicKey(userInfo.referrer);
    const referrerState = this.pdaApi.findReferrerStatePDA(
      referrer,
      stakingMint,
      rewardsMint
    );

    return this.program.methods
      .updateReferrerFeeBps(newBps)
      .accounts({
        admin,
        payer: admin,
        // @ts-expect-error TS-2353
        globalState,
        referrer,
        referrerState,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async claimReferrerRewardsInstruction(
    admin: PublicKey,
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthority] = this.pdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const [userState] = this.pdaApi.findUserStatePDA(
      user,
      stakingMint,
      rewardsMint
    );

    const userInfo = await this.pdaApi.getUserStakingInfo(
      user,
      stakingMint,
      rewardsMint
    );

    const referrer = new PublicKey(userInfo.referrer);

    const [referrerState] = this.pdaApi.findReferrerStatePDA(
      referrer,
      stakingMint,
      rewardsMint
    );

    const [referrerTokenAccount, rewardsPoolAccount, checkpointsMetas] =
      await Promise.all([
        getAssociatedTokenAddress(rewardsMint, referrer),
        getAssociatedTokenAddress(rewardsMint, stakingAuthority, true),
        getLastChunksMetas(this.pdaApi, stakingMint, rewardsMint, 10),
      ]);

    return this.program.methods
      .claimReferrerRewardsForUser()
      .accounts({
        admin,
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        userState,
        rewardsMint,
        referrer,
        referrerTokenAccount,
        referrerState,
        rewardsPoolAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts(checkpointsMetas)
      .instruction();
  }

  /**
   * Update withdrawal fee (admin only)
   */

  async updateFeeInstruction(
    admin: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newFee: BN
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    return this.program.methods
      .updateFee(newFee)
      .accounts({
        admin,
        //@ts-expect-error TS-2353
        globalState,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  /**
   * Withdraw from pool (admin only)
   */

  async withdrawAdminInstruction(
    admin: PublicKey,
    recepient: PublicKey,
    withdrawMint: PublicKey,
    amount: BN,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<TransactionInstruction> {
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthority] = this.pdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const poolTokenAccount = await getAssociatedTokenAddress(
      withdrawMint,
      stakingAuthority,
      true
    );

    const recepientTokenAccount = await getAssociatedTokenAddress(
      withdrawMint,
      recepient
    );

    return this.program.methods
      .withdrawAdmin(amount)
      .accounts({
        admin,
        recepient,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        tokenMint: withdrawMint,
        poolTokenAccount,
        recepientTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }
}
