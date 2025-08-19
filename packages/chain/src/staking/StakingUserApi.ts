import { Program, AnchorProvider, BN } from "@coral-xyz/anchor";
import {
  AccountMeta,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { StakingPdaApi } from "./StakingPdaApi";
import { Staking } from "../../target/types/staking";
import { StakingIDL } from "../index";
import { getLastChunksMetas } from "./common";

export class StakingUserApi {
  private program: Program<Staking>;
  private provider: AnchorProvider;
  private pdaApi: StakingPdaApi;

  constructor(provider: AnchorProvider, program?: Program<Staking>) {
    this.provider = provider;
    this.program =
      program ?? new Program<Staking>(StakingIDL as Staking, provider);

    this.pdaApi = new StakingPdaApi(provider, this.program);
  }

  /**
   * Deposit tokens into staking
   */
  async depositInstruction(
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    amount: BN,
    referrer: PublicKey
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

    const [
      userTokenAccount,
      stakingPoolAccount,
      referrerTokenAccount,
      checkpointsMetas,
    ] = await Promise.all([
      getAssociatedTokenAddress(stakingMint, user),
      getAssociatedTokenAddress(stakingMint, stakingAuthority, true),
      getAssociatedTokenAddress(rewardsMint, referrer, true),
      getLastChunksMetas(this.pdaApi, stakingMint, rewardsMint, 10),
    ]);

    return this.program.methods
      .deposit(amount)
      .accounts({
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        userState,
        stakingMint,
        rewardsMint,
        userTokenAccount,
        stakingPoolAccount,
        referrer,
        referrerTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts(checkpointsMetas)
      .instruction();
  }

  /**
   * Withdraw tokens from staking
   */
  async withdrawInstruction(
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    amount: BN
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

    const userTokenAccount = await getAssociatedTokenAddress(stakingMint, user);
    const stakingPoolAccount = await getAssociatedTokenAddress(
      stakingMint,
      stakingAuthority,
      true
    );

    const checkpointsMetas = await getLastChunksMetas(
      this.pdaApi,
      stakingMint,
      rewardsMint,
      10
    );

    return this.program.methods
      .withdraw(amount)
      .accounts({
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        userState,
        stakingMint,
        userTokenAccount,
        stakingPoolAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts(checkpointsMetas)
      .instruction();
  }

  /**
   * Claim rewards
   */
  async claimInstruction(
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

    const [
      userTokenAccount,
      referrerTokenAccount,
      rewardsPoolAccount,
      checkpointsMetas,
    ] = await Promise.all([
      getAssociatedTokenAddress(rewardsMint, user),
      getAssociatedTokenAddress(rewardsMint, new PublicKey(userInfo.referrer)),
      getAssociatedTokenAddress(rewardsMint, stakingAuthority, true),
      getLastChunksMetas(this.pdaApi, stakingMint, rewardsMint, 10),
    ]);

    return this.program.methods
      .claim()
      .accounts({
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        userState,
        rewardsMint,
        userTokenAccount,
        referrerTokenAccount,
        rewardsPoolAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts(checkpointsMetas)
      .instruction();
  }

  /**
   * Claim referral rewards
   */
  async claimReferrerInstruction(
    referrer: PublicKey,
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

    const [referrerTokenAccount, rewardsPoolAccount, checkpointsMetas] =
      await Promise.all([
        getAssociatedTokenAddress(
          rewardsMint,
          new PublicKey(userInfo.referrer)
        ),
        getAssociatedTokenAddress(rewardsMint, stakingAuthority, true),
        getLastChunksMetas(this.pdaApi, stakingMint, rewardsMint, 10),
      ]);

    return this.program.methods
      .claimReferral()
      .accounts({
        referrer,
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        userState,
        rewardsMint,
        referrerTokenAccount,
        rewardsPoolAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts(checkpointsMetas)
      .instruction();
  }

  /**
   * Faucet: transfer up to capped amount of staking tokens from the pool to user.
   */
  async faucetInstruction(
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    amount: BN
  ): Promise<TransactionInstruction> {
    // PDAs
    const [globalState] = this.pdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );
    const [stakingAuthority] = this.pdaApi.findAuthorityPDA(
      stakingMint,
      rewardsMint
    );

    // ATAs (staking mint on both sides)
    const userTokenAccount = await getAssociatedTokenAddress(stakingMint, user);
    const stakingPoolAccount = await getAssociatedTokenAddress(
      stakingMint,
      stakingAuthority,
      true // allowOwnerOffCurve for PDA
    );

    return this.program.methods
      .faucet(amount)
      .accounts({
        user,
        // @ts-expect-error TS-2353
        globalState,
        stakingAuthority,
        stakingMint,
        userTokenAccount,
        stakingPoolAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }
}
