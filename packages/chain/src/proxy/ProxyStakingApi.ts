import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Proxy } from "../../target/types/proxy";
import { ProxyPdaApi } from "./ProxyPdaApi";
import {
  getLastChunksMetas,
  ProxyApi,
  ProxyIDL,
  Staking,
  StakingAdminApi,
  StakingIDL,
  StakingPdaApi,
} from "../index";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

export class ProxyStakingApi {
  private program: Program<Proxy>;
  private provider: AnchorProvider;
  private proxyApi: ProxyApi;
  private proxyPdaApi: ProxyPdaApi;

  private stakingProgram: Program<Staking>;
  private stakingAdminApi: StakingAdminApi;
  private stakingPdaApi: StakingPdaApi;

  constructor(
    provider: AnchorProvider,
    program?: Program<Proxy>,
    stakingProgram?: Program<Staking>
  ) {
    this.provider = provider;
    this.program =
      program ?? (new Program(ProxyIDL as Proxy, provider) as Program<Proxy>);

    this.proxyApi = new ProxyApi(provider, this.program);
    this.proxyPdaApi = new ProxyPdaApi(provider, this.program);

    this.stakingProgram =
      stakingProgram ?? new Program<Staking>(StakingIDL as Staking, provider);
    this.stakingAdminApi = new StakingAdminApi(provider, this.stakingProgram);
    this.stakingPdaApi = new StakingPdaApi(provider, this.stakingProgram);
  }

  async initializeInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    proxyPayer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    initialBaseRate: BN, // 0.1% per sec (in 18 decimal fixed-point)
    initialBonusRate: BN, // 0.1% per sec (in 18 decimal fixed-point)
    initialBonusTargetAmount: BN,
    initialBonusTargetTimeDiff: number,
    initialFeeBasisPoints: BN,
    initialReferralFeeBps: number
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for initialize
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "initialize",
      {
        initialBaseRate,
        initialBonusRate,
        initialBonusTargetAmount,
        initialBonusTargetTimeDiff,
        initialFeeBasisPoints,
        initialReferralFeeBps,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthorityPDA] = this.stakingPdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const [firstChunk] = this.stakingPdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      0
    );

    const accountMeta = [
      { pubkey: managerPDA, isWritable: true, isSigner: false },
      { pubkey: proxyPayer, isWritable: true, isSigner: true },
      { pubkey: stakingGlobalStatePDA, isWritable: true, isSigner: false },
      { pubkey: stakingAuthorityPDA, isWritable: true, isSigner: false },
      { pubkey: stakingMint, isWritable: false, isSigner: false },
      { pubkey: rewardsMint, isWritable: false, isSigner: false },
      { pubkey: firstChunk, isWritable: true, isSigner: false },
      { pubkey: TOKEN_PROGRAM_ID, isWritable: false, isSigner: false },
      {
        pubkey: SystemProgram.programId,
        isWritable: false,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update base rate (admin only)
   */
  async updateBaseRateInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newRate: BN
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateBaseRate
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateBaseRate",
      {
        rate: newRate,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const accountMeta = [
      {
        pubkey: managerPDA,
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: stakingGlobalStatePDA,
        isWritable: true,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update base rate (admin only)
   */
  async updateBonusRateInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    proxyPayer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newRate: BN
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateBonusRate
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateBonusRate",
      {
        rate: newRate,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const globalState = await this.stakingPdaApi.getGlobalStakingInfo(
      stakingMint,
      rewardsMint
    );
    const [currentChunk] = this.stakingPdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      globalState.currentChunkId
    );
    const [nextChunk] = this.stakingPdaApi.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      ++globalState.currentChunkId
    );

    const accountMeta = [
      { pubkey: managerPDA, isWritable: true, isSigner: false },
      { pubkey: proxyPayer, isWritable: true, isSigner: true },
      { pubkey: stakingGlobalStatePDA, isWritable: true, isSigner: false },
      { pubkey: currentChunk, isWritable: true, isSigner: false },
      { pubkey: nextChunk, isWritable: true, isSigner: false },
      {
        pubkey: SystemProgram.programId,
        isWritable: false,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update bonus time diff (admin only)
   */
  async updateBonusTimeDiffInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    timeDiff: number
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateBonusTimeDiff
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateBonusTimeDiff",
      {
        timeDiff,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const accountMeta = [
      {
        pubkey: managerPDA,
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: stakingGlobalStatePDA,
        isWritable: true,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update global referral fee bps (admin only)
   */
  async updateGlobalReferralFeeBpsInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newBps: number
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateReferralFeeBps
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateGlobalReferralFeeBps",
      {
        bps: newBps,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const accountMeta = [
      {
        pubkey: managerPDA,
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: stakingGlobalStatePDA,
        isWritable: true,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update user referral fee bps (admin only)
   */
  async updateReferrerFeeBpsInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    proxyPayer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    referrer: PublicKey,
    newBps: number
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateReferralFeeBps
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateReferrerFeeBps",
      {
        bps: newBps,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [referrerState] = this.stakingPdaApi.findReferrerStatePDA(
      referrer,
      stakingMint,
      rewardsMint
    );

    const accountMeta = [
      {
        pubkey: managerPDA,
        isWritable: true,
        isSigner: false, // Will be signed by the PDA
      },
      {
        pubkey: proxyPayer,
        isWritable: true,
        isSigner: true, // Will be signed by current instruction
      },
      {
        pubkey: stakingGlobalStatePDA,
        isWritable: true,
        isSigner: false,
      },
      { pubkey: referrer, isWritable: true, isSigner: false },
      { pubkey: referrerState, isWritable: true, isSigner: false },
      { pubkey: TOKEN_PROGRAM_ID, isWritable: false, isSigner: false },
      {
        pubkey: ASSOCIATED_TOKEN_PROGRAM_ID,
        isWritable: false,
        isSigner: false,
      },
      {
        pubkey: SystemProgram.programId,
        isWritable: false,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Claim referral fees for a specific user (admin only)
   */
  async claimReferrerRewardsInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for claimReferralFee
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "claimReferrerRewardsForUser",
      {}
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthorityPDA] = this.stakingPdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const [userState] = this.stakingPdaApi.findUserStatePDA(
      user,
      stakingMint,
      rewardsMint
    );

    const userInfo = await this.stakingPdaApi.getUserStakingInfo(
      user,
      stakingMint,
      rewardsMint
    );

    const referrer = new PublicKey(userInfo.referrer);

    const [referrerState] = this.stakingPdaApi.findReferrerStatePDA(
      referrer,
      stakingMint,
      rewardsMint
    );

    const [referrerTokenAccount, rewardsPoolAccount, checkpointsMetas] =
      await Promise.all([
        getAssociatedTokenAddress(rewardsMint, referrer),
        getAssociatedTokenAddress(rewardsMint, stakingAuthorityPDA, true),
        getLastChunksMetas(this.stakingPdaApi, stakingMint, rewardsMint, 10),
      ]);

    const accountMeta = [
      { pubkey: managerPDA, isWritable: true, isSigner: false },
      { pubkey: user, isWritable: false, isSigner: false },
      { pubkey: stakingGlobalStatePDA, isWritable: true, isSigner: false },
      { pubkey: stakingAuthorityPDA, isWritable: false, isSigner: false },
      { pubkey: userState, isWritable: true, isSigner: false },
      { pubkey: rewardsMint, isWritable: false, isSigner: false },
      { pubkey: referrer, isWritable: true, isSigner: false },
      { pubkey: referrerTokenAccount, isWritable: true, isSigner: false },
      { pubkey: referrerState, isWritable: true, isSigner: false },
      { pubkey: rewardsPoolAccount, isWritable: true, isSigner: false },
      { pubkey: TOKEN_PROGRAM_ID, isWritable: false, isSigner: false },
      {
        pubkey: ASSOCIATED_TOKEN_PROGRAM_ID,
        isWritable: false,
        isSigner: false,
      },
      { pubkey: SystemProgram.programId, isWritable: false, isSigner: false },
      ...checkpointsMetas,
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Update withdrawal fee (admin only)
   */
  async updateFeeInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    newFee: BN
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for updateFee
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "updateFee",
      {
        fee: newFee,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const accountMeta = [
      {
        pubkey: managerPDA,
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: stakingGlobalStatePDA,
        isWritable: true,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }

  /**
   * Withdraw from pool (admin only)
   */
  async withdrawAdminInstruction(
    proxyAuthority: PublicKey,
    proxyOwner: PublicKey,
    recepient: PublicKey,
    withdrawMint: PublicKey,
    amount: BN,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<TransactionInstruction> {
    const [managerPDA, managerBump] =
      this.proxyPdaApi.findManagerAuthorityPDA(proxyOwner);

    // Create instruction data for withdrawAdmin
    const instructionData = this.stakingProgram.coder.instruction.encode(
      "withdrawAdmin",
      {
        amount,
      }
    );

    const [stakingGlobalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    const [stakingAuthorityPDA] = this.stakingPdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    const poolTokenAccount = await getAssociatedTokenAddress(
      withdrawMint,
      stakingAuthorityPDA,
      true
    );

    const recepientTokenAccount = await getAssociatedTokenAddress(
      withdrawMint,
      recepient,
      true
    );

    const accountMeta = [
      { pubkey: managerPDA, isWritable: true, isSigner: false },
      { pubkey: recepient, isWritable: true, isSigner: false },
      { pubkey: stakingGlobalStatePDA, isWritable: true, isSigner: false },
      { pubkey: stakingAuthorityPDA, isWritable: true, isSigner: false },
      { pubkey: withdrawMint, isWritable: false, isSigner: false },
      { pubkey: poolTokenAccount, isWritable: true, isSigner: false },
      { pubkey: recepientTokenAccount, isWritable: true, isSigner: false },
      { pubkey: TOKEN_PROGRAM_ID, isWritable: false, isSigner: false },
      {
        pubkey: SystemProgram.programId,
        isWritable: false,
        isSigner: false,
      },
    ];

    return this.proxyApi.proxyForwardSignedInstruction(
      proxyAuthority,
      proxyOwner,
      this.stakingProgram.programId,
      instructionData,
      accountMeta
    );
  }
}
