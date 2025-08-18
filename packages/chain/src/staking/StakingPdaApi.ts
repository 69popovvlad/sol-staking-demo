import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Staking, StakingIDL } from "../index";
import {
  Checkpoints,
  GlobalStakingInfo,
  RawCheckpoint,
  ReferrerState,
  UserStakingInfo,
  UserState,
} from "./interface";
import { PublicKey } from "@solana/web3.js";
import { Idl } from "@coral-xyz/anchor";
import { TransactionProcessor } from "../utils/TransactionProcessor";
import { TransactionResult, TransactionUtils } from "../utils";
const GLOBAL_STATE_SEED = Buffer.from("global");
const AUTHORITY_SEED = Buffer.from("authority");
const USER_STATE_SEED = Buffer.from("user");
const CHECKPOINTS_SEED = Buffer.from("checkpoints");
const REFERRER_SEED = Buffer.from("referrer");

const CHECKPOINT_DISCRIMINATOR_SIZE = 8;
const HEADER_SIZE_ALIGNED = 8;
const CHECKPOINT_SIZE = 40;

const ACC_PRECISION = new BN("1000000000000000000"); // 1e18 ACC_PRECISION from smart contract

export class StakingPdaApi extends TransactionProcessor<Staking> {
  constructor(provider: AnchorProvider, program?: Program<Staking>) {
    super(provider, StakingIDL as Idl, program);
  }

  /**
   * Helper function to find PDA for global state
   */
  findGlobalStatePDA(stakingMint: PublicKey, rewardsMint: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [GLOBAL_STATE_SEED, stakingMint.toBuffer(), rewardsMint.toBuffer()],
      this.program.programId
    );
  }

  /**
   * Helper function to find PDA for staking authority
   */
  findAuthorityPDA(stakingMint: PublicKey, rewardsMint: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [AUTHORITY_SEED, stakingMint.toBuffer(), rewardsMint.toBuffer()],
      this.program.programId
    );
  }

  /**
   * Helper function to find PDA for user state
   */
  findUserStatePDA(
    user: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ) {
    return PublicKey.findProgramAddressSync(
      [
        USER_STATE_SEED,
        user.toBuffer(),
        stakingMint.toBuffer(),
        rewardsMint.toBuffer(),
      ],
      this.program.programId
    );
  }

  /**
   * Helper function to find PDA for checkpoints state
   */
  findCheckpointsPDA(
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    chunkId: number
  ) {
    const chunkIdBuf = Buffer.alloc(1);
    chunkIdBuf.writeUInt8(chunkId, 0);

    return PublicKey.findProgramAddressSync(
      [
        CHECKPOINTS_SEED,
        stakingMint.toBuffer(),
        rewardsMint.toBuffer(),
        chunkIdBuf,
      ],
      this.program.programId
    );
  }

  /**
   * Helper function to find PDA for referrer state
   */
  findReferrerStatePDA(
    referrer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ) {
    return PublicKey.findProgramAddressSync(
      [
        REFERRER_SEED,
        referrer.toBuffer(),
        stakingMint.toBuffer(),
        rewardsMint.toBuffer(),
      ],
      this.program.programId
    );
  }

  /**
   * Gets the current user state info
   *
   * @param userAddress The user's wallet address
   * @param stakingMint The staking token mint address
   * @param rewardsMint The rewards token mint address
   * @returns Object containing user state info
   */
  async getUserStateInfo(
    userAddress: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<UserState> {
    // Find user state PDA address
    const [userStateAddress] = this.findUserStatePDA(
      userAddress,
      stakingMint,
      rewardsMint
    );

    // Fetch accounts
    try {
      // Fetch states
      return await this.program.account.userState.fetch(userStateAddress);
    } catch (error: any) {
      // If user hasn't staked yet (account doesn't exist)
      if (error.message?.includes("Account does not exist")) {
        return {
          stakedAmount: new BN(0),
          rewardDebt: new BN(0),
          accumulatedBase: new BN(0),
          accumulatedBonus: new BN(0),
          bonusActivatedTime: new BN(0),
          referrer: PublicKey.default,
        };
      }

      throw error;
    }
  }

  /**
   * Gets the current global staking status
   *
   * @param stakingMint The staking token mint address
   * @param rewardsMint The rewards token mint address
   * @returns Object containing staked amount and pending rewards
   */
  async getGlobalStakingInfo(
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<GlobalStakingInfo> {
    // Find global PDA address
    const [globalStateAddress] = this.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    // Fetch global state
    const globalState =
      await this.program.account.globalState.fetch(globalStateAddress);

    return {
      ...globalState,
    };
  }

  /**
   * Gets the current staking status for a user including deposit amount and earned rewards
   *
   * @param userAddress The user's wallet address
   * @param stakingMint The staking token mint address
   * @param rewardsMint The rewards token mint address
   * @returns Object containing staked amount and pending rewards
   */
  async getUserStakingInfo(
    userAddress: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<UserStakingInfo> {
    // Find user state PDA address
    const [userStateAddress] = this.findUserStatePDA(
      userAddress,
      stakingMint,
      rewardsMint
    );

    // Fetch accounts
    try {
      // Fetch states
      const [globalState, userState] = await Promise.all([
        this.getGlobalStakingInfo(stakingMint, rewardsMint),
        this.program.account.userState.fetch(userStateAddress),
      ]);

      this.getCheckpointsChunk;

      let pendingBaseRewards = userState.accumulatedBase;
      let pendingBonusRewards = userState.accumulatedBonus;

      // Only calculate additional rewards if user has staked tokens
      if (
        userState.stakedAmount.gt(new BN(0)) &&
        globalState.totalStaked.gt(new BN(0))
      ) {
        // Calculate pending rewards in addition to already accumulated rewards
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const timeDiff = currentTimestamp - globalState.lastUpdate.toNumber();

        // Calculate additional accumulated base rewards per share since last update
        let additionalBasePerShare = new BN(0);
        if (timeDiff > 0) {
          const additionalReward = globalState.baseRate.muln(timeDiff);
          additionalBasePerShare = additionalReward;
        }

        // Calculate user's share of the additional base rewards
        const totalAccumulatedBasePerShare =
          globalState.baseAccumulatedPerShare.add(additionalBasePerShare);

        const accumulatedDiff = totalAccumulatedBasePerShare.sub(
          userState.rewardDebt
        );
        const additionalPending = accumulatedDiff
          .mul(userState.stakedAmount)
          .div(ACC_PRECISION);

        // Add additional pending rewards
        pendingBaseRewards = pendingBaseRewards.add(additionalPending);

        // === BONUS REWARDS ===
        const bonusActivatedTime = userState.bonusActivatedTime;
        if (bonusActivatedTime.gt(new BN(0))) {
          const currentTime = new BN(currentTimestamp);
          const eligibleTime = bonusActivatedTime.add(
            new BN(globalState.bonusTargetTimeDiff)
          );

          const calculationStartTime = BN.max(
            userState.lastBonusClaimTime,
            eligibleTime
          );

          if (currentTime.gt(calculationStartTime)) {
            let remainingTimeDiff = currentTime
              .sub(calculationStartTime)
              .toNumber();

            // Calculate additional accumulated bonus rewards per share since last update
            let additionalBonusPerShare = new BN(0);
            if (timeDiff > 0) {
              const additionalReward = globalState.bonusRate.muln(timeDiff);
              additionalBonusPerShare = additionalReward;
            }

            // Calculate user's share of the additional bonus rewards
            const totalAccumulatedBonusPerShare =
              globalState.bonusAccumulatedPerShare.add(additionalBonusPerShare);

            let bonusAccumulatedPerShare = new BN(0);
            let currentAccumulated = totalAccumulatedBonusPerShare;
            let currentTs = currentTime.toNumber();

            for (
              let chunkId = globalState.currentChunkId;
              chunkId >= 0 && remainingTimeDiff > 0;
              chunkId--
            ) {
              try {
                const chunk = await this.getCheckpointsChunk(
                  stakingMint,
                  rewardsMint,
                  chunkId
                );
                const checkpoints = chunk.checkpoints
                  .map((c) => ({
                    timestamp: c.timestamp.toNumber(),
                    accumulatedPerToken: new BN(
                      c.accumulatedPerToken.toString()
                    ),
                  }))
                  .sort((a, b) => b.timestamp - a.timestamp); // newest to oldest

                for (const checkpoint of checkpoints) {
                  const timeBetween = currentTs - checkpoint.timestamp;
                  if (timeBetween <= 0) continue;

                  const timeToUse = Math.min(remainingTimeDiff, timeBetween);
                  const accumulatedDiff = currentAccumulated.sub(
                    checkpoint.accumulatedPerToken
                  );

                  let proportionalAccumulated: BN;
                  if (timeBetween >= remainingTimeDiff) {
                    proportionalAccumulated = accumulatedDiff
                      .muln(timeToUse)
                      .divn(timeBetween);
                    remainingTimeDiff = 0;
                  } else {
                    proportionalAccumulated = accumulatedDiff;
                    remainingTimeDiff -= timeBetween;
                  }

                  bonusAccumulatedPerShare = bonusAccumulatedPerShare.add(
                    proportionalAccumulated
                  );
                  currentAccumulated = checkpoint.accumulatedPerToken;
                  currentTs = checkpoint.timestamp;

                  if (remainingTimeDiff <= 0) break;
                }
              } catch (err) {
                // Skip missing or broken chunks
                continue;
              }
            }

            const bonusAmount = bonusAccumulatedPerShare
              .mul(userState.stakedAmount)
              .div(ACC_PRECISION);

            pendingBonusRewards = pendingBonusRewards.add(bonusAmount);
          }
        }
      }

      return {
        stakedAmount: userState.stakedAmount.toString(),
        rewardDebt: userState.rewardDebt.toString(),
        accumulatedBase: userState.accumulatedBase.toString(),
        accumulatedBonus: userState.accumulatedBonus.toString(),
        bonusActivatedTime: userState.bonusActivatedTime.toString(),
        lastBonusClaimTime: userState.lastBonusClaimTime.toString(),
        referrer: userState.referrer.toBase58(),
        referrerAlreadyClaimed: userState.referrerAlreadyClaimed.toString(),
        calculatedBasePendingRewards: pendingBaseRewards.toString(),
        calculatedBonusPendingRewards: pendingBonusRewards.toString(),
      };
    } catch (error: any) {
      // If user hasn't staked yet (account doesn't exist)
      if (error.message?.includes("Account does not exist")) {
        return {
          stakedAmount: "0",
          rewardDebt: "0",
          accumulatedBase: "0",
          accumulatedBonus: "0",
          bonusActivatedTime: "0",
          lastBonusClaimTime: "0",
          referrer: PublicKey.default.toBase58(),
          referrerAlreadyClaimed: "0",
          calculatedBasePendingRewards: "0",
          calculatedBonusPendingRewards: "0",
        };
      }

      throw error;
    }
  }

  async getCheckpointsChunk(
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    chunkId: number
  ): Promise<Checkpoints> {
    const [checkpointsAddress] = this.findCheckpointsPDA(
      stakingMint,
      rewardsMint,
      chunkId
    );

    const [checkpointsInfo, accountInfo] = await Promise.all([
      this.program.account.checkpoints.fetch(checkpointsAddress),
      this.program.provider.connection.getAccountInfo(checkpointsAddress),
    ]);
    if (!accountInfo) throw new Error("Checkpoints account not found");

    const data = accountInfo.data;

    // Skip discriminator & header
    const offset = CHECKPOINT_DISCRIMINATOR_SIZE + HEADER_SIZE_ALIGNED;

    const checkpoints: RawCheckpoint[] = [];
    const checkpointCount = checkpointsInfo.currentCount;
    for (let i = 0; i < checkpointCount; i++) {
      const cpOffset = offset + i * CHECKPOINT_SIZE;
      const cp = this.parseCheckpoint(data, cpOffset);
      checkpoints.push(cp);
    }

    return {
      ...checkpointsInfo,
      checkpoints,
    };
  }

  private parseCheckpoint(buffer: Buffer, offset: number): RawCheckpoint {
    // Read timestamp as i64 (8 bytes)
    const timestamp = new BN(buffer.readBigInt64LE(offset).toString());

    // Read percentage as u128 (16 bytes) - two u64
    const percentageLow = buffer.readBigUInt64LE(offset + 8);
    const percentageHigh = buffer.readBigUInt64LE(offset + 16);
    const percentage = new BN(percentageLow.toString()).add(
      new BN(percentageHigh.toString()).shln(64)
    );

    // Read accumulated_per_token as u128 (16 bytes) - two u64
    const accumulatedLow = buffer.readBigUInt64LE(offset + 24);
    const accumulatedHigh = buffer.readBigUInt64LE(offset + 32);
    const accumulatedPerToken = new BN(accumulatedLow.toString()).add(
      new BN(accumulatedHigh.toString()).shln(64)
    );

    return {
      timestamp,
      percentage,
      accumulatedPerToken,
    };
  }

  /**
   * Lists all UserState PDAs where staked_amount > 0.
   */
  async getActiveUsers(): Promise<string[]> {
    // Anchor automatically fetches discriminator + raw account data
    const states = await this.program.account.userState.all();
    const zero = new BN(0);
    return states
      .filter((s) => new BN(s.account.stakedAmount.toString()).gt(zero))
      .map((s) => s.account.user.toString());
  }

  /**
   * Lists all users PDAs with specified referrer.
   */
  async getAllReferrals(referrer: PublicKey): Promise<string[]> {
    // Anchor automatically fetches discriminator + raw account data
    const states = await this.program.account.userState.all();
    return states
      .filter((s) => s.account.referrer.equals(referrer))
      .map((s) => s.account.user.toString());
  }

  /**
   * Lists all UserStates PDAs with specified referrer.
   */
  async getAllReferralsStates(referrer: PublicKey): Promise<UserState[]> {
    const states = await this.program.account.userState.all();
    return states
      .filter((s) => s.account.referrer.equals(referrer))
      .map((s) => s.account);
  }

  /**
   * Gets the current referrer state info
   *
   * @param referrer The referrer's wallet address
   * @param stakingMint The staking token mint address
   * @param rewardsMint The rewards token mint address
   * @returns Object containing referrer state info
   */
  async getReferrerStateInfo(
    referrer: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey
  ): Promise<ReferrerState> {
    const [referrerState] = this.findReferrerStatePDA(
      referrer,
      stakingMint,
      rewardsMint
    );
    return await this.program.account.referrerState.fetch(referrerState);
  }

  /**
   * Fetches all stake/unstake/claim transactions since `fromTimestamp`.
   * Improved to better handle local networks and provide more reliable results.
   * Ensures proper filtering by token pair.
   */
  async getTransactions(
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    fromTimestamp: Date,
    maxBlocksToProcess: number = 0
  ): Promise<TransactionResult[]> {
    // Derive the global state PDA for this mint pair
    const [globalStatePDA] = this.findGlobalStatePDA(stakingMint, rewardsMint);

    return TransactionUtils.getSignaturesAndProcess(
      this.provider,
      this.program.programId,
      globalStatePDA,
      stakingMint,
      rewardsMint,
      fromTimestamp,
      (tx, globalPDA, tknA, tknB, sigInfo) =>
        this.processStakingTransaction(tx, globalPDA, tknA, tknB, sigInfo),
      maxBlocksToProcess
    );
  }

  /**
   * Process a single transaction to extract staking operations
   * With additional token pair filtering for proper transaction selection
   */
  private processStakingTransaction(
    tx: any,
    globalStatePDA: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    sigInfo?: { signature: string; blockTime: number | null }
  ): TransactionResult[] | null {
    try {
      // Use the shared token pair validator from the base class
      if (
        !this.validateTokenPair(tx, globalStatePDA, stakingMint, rewardsMint)
      ) {
        return null;
      }

      // Find all staking instructions (there might be multiple in one tx)
      const stakingInstructions = this.findProgramInstructions(
        tx.transaction.message.instructions
      );

      if (stakingInstructions.length === 0) return null;

      // Process each instruction
      const results = stakingInstructions.map((ix) => {
        try {
          const { name, args } = this.decodeInstruction(ix);

          // Only process stake, unstake, and claim instructions
          if (!["deposit", "withdraw", "claim", "claimReferral"].includes(name))
            return null;

          // Get the timestamp from the transaction or fallback to current time
          let timestamp: string;
          if (sigInfo?.blockTime) {
            timestamp = new Date(sigInfo.blockTime * 1000).toISOString();
          } else if (tx.blockTime) {
            timestamp = new Date(tx.blockTime * 1000).toISOString();
          } else {
            timestamp = new Date().toISOString();
          }

          // Get the user (signer) from the first account key (usually the payer)
          const user = tx.transaction.message.accountKeys[0].pubkey.toString();

          // Add token transfers to result object
          const transfers = this.getTokenTransfers(tx);

          return {
            name,
            user,
            timestamp,
            txHash: sigInfo?.signature || tx.transaction.signatures[0],
            args,
            transfers,
          };
        } catch (error) {
          console.warn("Error processing staking instruction:", error);
          return null;
        }
      });

      return results.filter((x): x is NonNullable<typeof x> => x !== null);
    } catch (error) {
      console.warn("Error in processStakingTransaction:", error);
      return null;
    }
  }
}
