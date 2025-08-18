import {
  AnchorProvider,
  BN,
  Program,
  setProvider,
  web3,
  workspace,
} from "@coral-xyz/anchor";
import {
  createAtaAndGet,
  createNewUser,
  expectBnEqual,
  getBalance,
  getOrCreateMint,
  mintTokens,
} from "../utils";
import { Staking } from "../../target/types/staking";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { expect } from "chai";
import { describe, it, before } from "mocha";
import { StakingAdminApi, StakingPdaApi, StakingUserApi } from "../../src";
import { sendAndConfirmAs } from "../../src/utils/send";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

const ACC_PRECISION = new BN("1000000000000");

export function stakingBonusRate() {
  describe("staking bonus rate", () => {
    const provider = AnchorProvider.env();
    setProvider(provider);

    const program = workspace.Staking as Program<Staking>;
    const stakingAdminApi = new StakingAdminApi(provider, program);
    const stakingUserApi = new StakingUserApi(provider, program);
    const stakingPdaApi = new StakingPdaApi(provider, program);

    const admin = web3.Keypair.generate();
    const hacker = web3.Keypair.generate();

    let stakingMint: web3.PublicKey;
    let rewardsMint: web3.PublicKey;

    let adminStakingATA: web3.PublicKey;
    let hackerStakingATA: web3.PublicKey;

    let globalStatePDA: web3.PublicKey;
    let stakingAuthorityPDA: web3.PublicKey;
    let stakingPoolAccount: web3.PublicKey;
    let rewardsPoolAccount: web3.PublicKey;

    before(async () => {
      // Airdrop SOL to ...
      for (let user of [admin, hacker]) {
        const airdropSignatureAdmin = await provider.connection.requestAirdrop(
          user.publicKey,
          10 * web3.LAMPORTS_PER_SOL
        );
        await provider.connection.confirmTransaction(
          {
            signature: airdropSignatureAdmin,
          } as web3.TransactionConfirmationStrategy,
          "confirmed"
        );
      }

      stakingMint = await getOrCreateMint(provider, admin, 6);
      rewardsMint = await getOrCreateMint(provider, admin, 6);

      adminStakingATA = await createAtaAndGet(
        provider.connection,
        stakingMint,
        admin.publicKey,
        admin
      );

      hackerStakingATA = await createAtaAndGet(
        provider.connection,
        stakingMint,
        hacker.publicKey,
        hacker
      );

      const ix = await stakingAdminApi.initializeInstruction(
        admin.publicKey,
        admin.publicKey,
        stakingMint,
        rewardsMint,
        new BN("100000000000000000"),
        new BN("0"),
        new BN("100000000"),
        2592000,
        new BN(25),
        2000
      );
      await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

      const globalPDA = stakingPdaApi.findGlobalStatePDA(
        stakingMint,
        rewardsMint
      );
      globalStatePDA = globalPDA[0];
      const authorityPDA = stakingPdaApi.findAuthorityPDA(
        stakingMint,
        rewardsMint
      );
      stakingAuthorityPDA = authorityPDA[0];

      stakingPoolAccount = await createAtaAndGet(
        provider.connection,
        stakingMint,
        stakingAuthorityPDA,
        admin,
        true
      );

      rewardsPoolAccount = await createAtaAndGet(
        provider.connection,
        rewardsMint,
        stakingAuthorityPDA,
        admin,
        true
      );

      // Fund the rewards pool
      await mintTokens(
        provider.connection,
        rewardsMint,
        rewardsPoolAccount,
        admin,
        1_000_000_000_000 // 1,000,000 tokens with 6 decimals
      );

      await mintTo(
        provider.connection,
        admin,
        stakingMint,
        stakingPoolAccount,
        admin,
        100_000_000
      );
    });

    it("create 2nd chunk", async () => {
      let globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );

      const rates = [
        new BN("100000000000000000"),
        new BN("200000000000000000"),
        new BN("400000000000000000"),
      ];

      let updatesTarget = 0;
      while (updatesTarget < 200) {
        const ix = await stakingAdminApi.updateBonusRateInstruction(
          admin.publicKey,
          admin.publicKey,
          stakingMint,
          rewardsMint,
          rates[updatesTarget % rates.length]
        );
        await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

        ++updatesTarget;
      }

      const ix = await stakingAdminApi.updateBonusRateInstruction(
        admin.publicKey,
        admin.publicKey,
        stakingMint,
        rewardsMint,
        new BN("100000000000000000")
      );
      await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

      globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const resultRate = globalState.bonusRate;
      expect(resultRate.toString()).eq(new BN("100000000000000000").toString());

      const [chunk0, chunk1] = await Promise.all([
        stakingPdaApi.getCheckpointsChunk(stakingMint, rewardsMint, 0),
        stakingPdaApi.getCheckpointsChunk(stakingMint, rewardsMint, 1),
      ]);

      let currentCheckpointINdex = 0;
      for (const checkpoint of chunk0.checkpoints) {
        checkpoint.percentage == rates[currentCheckpointINdex % rates.length];
        ++currentCheckpointINdex;
      }

      expect(chunk1.checkpoints[0].percentage.toString()).eq(
        new BN("100000000000000000").toString()
      );
    });

    it("accrues correct base + bonus when bonusRate changes", async () => {
      //----------------------------------------------------------------
      // 1) create a new user + stake 1_000 tokens
      //----------------------------------------------------------------
      const { user, userATA_A: userStakeATA } = await createNewUser(
        provider,
        admin,
        stakingMint,
        rewardsMint,
        1_000_000_000, // 1 000 staking
        0
      );

      const stakingAmount = new BN(1_000_000_000);
      await depositWithUser(user, stakingAmount);

      // Calculate the state after the steak
      let userInfoBefore = await stakingPdaApi.getUserStakingInfo(
        user.publicKey,
        stakingMint,
        rewardsMint
      );

      //----------------------------------------------------------------
      // 2) 200 consecutive bonusRate changes
      //----------------------------------------------------------------
      const RATES = [
        new BN("100000000000000000"), // 1×
        new BN("200000000000000000"), // 2×
        new BN("400000000000000000"), // 4×
      ];
      const CHANGES = 200;
      const GAP_SEC = 2; // "time" between changes

      for (let i = 0; i < CHANGES; ++i) {
        await advanceClock(provider, GAP_SEC);

        const ix = await stakingAdminApi.updateBonusRateInstruction(
          admin.publicKey,
          admin.publicKey,
          stakingMint,
          rewardsMint,
          RATES[i % RATES.length]
        );
        await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);
      }

      //----------------------------------------------------------------
      // 3) wait a little longer before claiming
      //----------------------------------------------------------------
      await advanceClock(provider, 5);

      //----------------------------------------------------------------
      // 4) trigger the calculation on-chain with any instruction, eg. claim()
      //----------------------------------------------------------------
      await claimWithUser(user);

      //----------------------------------------------------------------
      // 5) take current accounts
      //----------------------------------------------------------------
      const userInfoAfter = await stakingPdaApi.getUserStakingInfo(
        user.publicKey,
        stakingMint,
        rewardsMint
      );
      const [globalStatePDA] = stakingPdaApi.findGlobalStatePDA(
        stakingMint,
        rewardsMint
      );
      const globalState =
        await program.account.globalState.fetch(globalStatePDA);

      //----------------------------------------------------------------
      // 6) calculate the "expected" off-chain with the same algorithm,
      // as the use-case in Rust (`update_rewards` + `update_bonus`)
      //----------------------------------------------------------------
      const staked = new BN(userInfoBefore.stakedAmount);

      // ----- base part ------------------------------------------------
      const rewardDebtBefore = new BN(userInfoBefore.rewardDebt);
      const diffBase = new BN(globalState.baseAccumulatedPerShare).sub(
        rewardDebtBefore
      );
      const expectBase = diffBase.mul(staked).div(ACC_PRECISION);

      // ----- bonus part -----------------------------------------------
      // collect checkpoints (chunks go from 0..last)
      // and reproduce `update_bonus`
      //
      // the helper below does exactly the same as the Rust code, only on BN.
      //
      const checkpoints: {
        ts: number;
        acc: BN;
      }[] = [];
      const lastChunkId = globalState.currentChunkId;

      for (let id = 0; id <= lastChunkId; ++id) {
        const chunk = await stakingPdaApi.getCheckpointsChunk(
          stakingMint,
          rewardsMint,
          id
        );
        chunk.checkpoints.forEach((c) =>
          checkpoints.push({
            ts: c.timestamp.toNumber(),
            acc: c.accumulatedPerToken as BN,
          })
        );
      }
      // sort in ascending order
      checkpoints.sort((a, b) => a.ts - b.ts);

      const nowTs = (await provider.connection.getBlockTime(
        await provider.connection.getSlot("confirmed")
      )) as number;

      const expectBonus = calcBonusOffchain(
        staked,
        new BN(userInfoBefore.accumulatedBonus),
        Number(userInfoBefore.bonusActivatedTime),
        Number(userInfoBefore.lastBonusClaimTime),
        new BN(globalState.bonusAccumulatedPerShare),
        checkpoints,
        nowTs,
        ACC_PRECISION
      );

      //----------------------------------------------------------------
      // 7) Check
      //----------------------------------------------------------------
      expectBnEqual(new BN(userInfoAfter.accumulatedBase), expectBase);
      expectBnEqual(new BN(userInfoAfter.accumulatedBonus), expectBonus);
    });

    async function depositWithUser(user: web3.Keypair, stakingAmount: BN) {
      const userATA_staking = await createAtaAndGet(
        provider.connection,
        stakingMint,
        user.publicKey,
        admin
      );

      const [userStakingState] = stakingPdaApi.findUserStatePDA(
        user.publicKey,
        stakingMint,
        rewardsMint
      );

      const initialBalance_user_A = await getBalance(
        provider.connection,
        user.publicKey,
        stakingMint
      );

      const ix = await stakingUserApi.depositInstruction(
        user.publicKey,
        stakingMint,
        rewardsMint,
        stakingAmount,
        admin.publicKey
      );
      await sendAndConfirmAs(provider.connection, [ix], user, [user]);

      const resultBalance_user_A = await getBalance(
        provider.connection,
        user.publicKey,
        stakingMint
      );

      expect(resultBalance_user_A.toString()).eq(
        initialBalance_user_A.sub(stakingAmount).toString()
      );
    }

    async function withdrawWithUser(user: web3.Keypair, withdrawalAmount: BN) {
      const [initialBalance_user_A, ix] = await Promise.all([
        getBalance(provider.connection, user.publicKey, stakingMint),
        stakingUserApi.withdrawInstruction(
          user.publicKey,
          stakingMint,
          rewardsMint,
          withdrawalAmount
        ),
      ]);

      await sendAndConfirmAs(provider.connection, [ix], user, [user]);

      const [globalStatePDA] = stakingPdaApi.findGlobalStatePDA(
        stakingMint,
        rewardsMint
      );
      const globalState =
        await program.account.globalState.fetch(globalStatePDA);
      const fee = globalState.feeBasisPoints;
      const calculatedFee = withdrawalAmount.mul(fee).div(new BN(100_000)); // 100% = 100,000 basis points

      const resultBalance_user_A = await getBalance(
        provider.connection,
        user.publicKey,
        stakingMint
      );

      expect(resultBalance_user_A.toString()).eq(
        initialBalance_user_A
          .add(withdrawalAmount)
          .sub(calculatedFee)
          .toString()
      );
    }

    async function claimWithUser(user: web3.Keypair) {
      const [initialBalance_user_B, userInfo] = await Promise.all([
        getBalance(provider.connection, user.publicKey, rewardsMint),
        stakingPdaApi.getUserStakingInfo(
          user.publicKey,
          stakingMint,
          rewardsMint
        ),
      ]);

      const txs: TransactionInstruction[] = [];

      const ix = await stakingUserApi.claimInstruction(
        user.publicKey,
        stakingMint,
        rewardsMint
      );
      txs.push(ix);
      await sendAndConfirmAs(provider.connection, txs, user, [user]);

      const resultBalance_user_B = await getBalance(
        provider.connection,
        user.publicKey,
        rewardsMint
      );

      expect(Number(resultBalance_user_B)).gt(Number(initialBalance_user_B));
    }
  });
}

/**
 * Full copy of the `update_bonus` algorithm, only on BN + JS timestamp.
 */
function calcBonusOffchain(
  staked: BN,
  accumulatedBonusBefore: BN,
  bonusActivatedTime: number,
  lastBonusClaim: number,
  globalBonusAcc: BN,
  cps: { ts: number; acc: BN }[],
  nowTs: number,
  ACC: BN
): BN {
  if (bonusActivatedTime <= 0) return accumulatedBonusBefore;

  const calcStart =
    lastBonusClaim > bonusActivatedTime ? lastBonusClaim : bonusActivatedTime;

  if (nowTs <= calcStart) return accumulatedBonusBefore;

  let remaining = nowTs - calcStart;
  let curAcc = globalBonusAcc;
  let curTs = nowTs;
  let bonusAccPerShare = new BN(0);

  // we go from the last checkpoint to the first one
  for (let i = cps.length - 1; i >= 0 && remaining > 0; --i) {
    const cp = cps[i];
    const timeBetween = curTs - cp.ts;
    if (timeBetween <= 0) continue;

    const timeToUse = Math.min(remaining, timeBetween);
    if (timeToUse > 0) {
      const accDiff = curAcc.sub(cp.acc);
      if (timeBetween >= remaining) {
        // proportionally
        bonusAccPerShare = bonusAccPerShare.add(
          accDiff.mul(new BN(timeToUse)).div(new BN(timeBetween))
        );
        remaining = 0;
      } else {
        bonusAccPerShare = bonusAccPerShare.add(accDiff);
        remaining -= timeBetween;
      }
    }
    curAcc = cp.acc;
    curTs = cp.ts;
  }

  const bonusRewards = bonusAccPerShare.mul(staked).div(ACC);
  return accumulatedBonusBefore.add(bonusRewards);
}

/**
 * Rewinds the local validator forward by N seconds.
 * If the test is not running on localhost — fallback to real sleep.
 */
export async function advanceClock(provider: AnchorProvider, seconds: number) {
  const isLocal = provider.connection.rpcEndpoint.includes("127.0.0.1");
  if (!isLocal) {
    await new Promise((r) => setTimeout(r, seconds * 1000));
    return;
  }

  try {
    // Use the correct RPC method for the local validator
    const currentClock = await provider.connection.getEpochInfo();
    const slotsToAdvance = Math.ceil(seconds / 0.4); // 400ms per slot

    // @ts-ignore
    await provider.connection._rpcRequest("setSlot", [
      currentClock.absoluteSlot + slotsToAdvance,
    ]);

    // Force a new block to be created
    const tmp = web3.Keypair.generate();
    await provider.connection.requestAirdrop(
      tmp.publicKey,
      web3.LAMPORTS_PER_SOL
    );
  } catch (error) {
    console.warn("Clock advance failed, using sleep fallback");
    await new Promise((r) => setTimeout(r, seconds * 1000));
  }
}
