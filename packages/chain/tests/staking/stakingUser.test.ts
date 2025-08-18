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
  getBalance,
  getOrCreateMint,
  mintTokens,
  sleep,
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

export function stakingUser() {
  describe("user methods", () => {
    const provider = AnchorProvider.env();
    setProvider(provider);

    const program = workspace.Staking as Program<Staking>;
    const stakingAdminApi = new StakingAdminApi(provider, program);
    const stakingUserApi = new StakingUserApi(provider, program);
    const stakingPdaApi = new StakingPdaApi(provider, program);

    const admin = web3.Keypair.generate();

    let stakingMint: web3.PublicKey;
    let rewardsMint: web3.PublicKey;

    before(async () => {
      // Airdrop SOL to ...
      const airdropSignatureAdmin = await provider.connection.requestAirdrop(
        admin.publicKey,
        10 * web3.LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(
        {
          signature: airdropSignatureAdmin,
        } as web3.TransactionConfirmationStrategy,
        "confirmed"
      );

      stakingMint = await getOrCreateMint(provider, admin, 6);
      rewardsMint = await getOrCreateMint(provider, admin, 6);

      const adminStakingATA = await createAtaAndGet(
        provider.connection,
        stakingMint,
        admin.publicKey,
        admin
      );

      const adminRewardsATA = await createAtaAndGet(
        provider.connection,
        rewardsMint,
        admin.publicKey,
        admin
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
      const globalStatePDA = globalPDA[0];
      const authorityPDA = stakingPdaApi.findAuthorityPDA(
        stakingMint,
        rewardsMint
      );
      const stakingAuthorityPDA = authorityPDA[0];

      const stakingPoolAccount = await createAtaAndGet(
        provider.connection,
        stakingMint,
        stakingAuthorityPDA,
        admin,
        true
      );

      const rewardsPoolAccount = await createAtaAndGet(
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

    it("deposit", async () => {
      const stakingAmount = new BN(100_000_000);
      const { user, userATA_A, userATA_B } = await createNewUser(
        provider,
        admin,
        stakingMint,
        rewardsMint,
        Number(stakingAmount),
        0
      );
      await depositWithUser(user, stakingAmount);
    });

    it("deposit & withdraw", async () => {
      const stakingAmount = new BN(100_000_000);
      const { user, userATA_A, userATA_B } = await createNewUser(
        provider,
        admin,
        stakingMint,
        rewardsMint,
        Number(stakingAmount),
        0
      );
      await depositWithUser(user, stakingAmount);
      await withdrawWithUser(user, stakingAmount);
    });

    it("deposit & withdraw & claim", async () => {
      const stakingAmount = new BN(100_000_000);
      const { user, userATA_A, userATA_B } = await createNewUser(
        provider,
        admin,
        stakingMint,
        rewardsMint,
        Number(stakingAmount),
        0
      );
      await depositWithUser(user, stakingAmount);

      await sleep(5_000);

      await withdrawWithUser(user, stakingAmount);

      await claimWithUser(user);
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
