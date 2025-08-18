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
  expectErrorIncludes,
  getOrCreateMint,
  mintTokens,
} from "../utils";
import { Staking } from "../../target/types/staking";
import { getAccount, mintTo } from "@solana/spl-token";
import { expect } from "chai";
import { describe, it, before } from "mocha";
import { StakingAdminApi, StakingPdaApi } from "../../src";
import { sendAndConfirmAs } from "../../src/utils/send";

export function stakingAdmin() {
  describe("only admin methods", () => {
    const provider = AnchorProvider.env();
    setProvider(provider);

    const program = workspace.Staking as Program<Staking>;
    const stakingAdminApi = new StakingAdminApi(provider, program);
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

    it("update fee (admin)", async () => {
      let globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const initialFee = globalState.feeBasisPoints;

      const newFee = initialFee.mul(new BN(2));
      const ix = await stakingAdminApi.updateFeeInstruction(
        admin.publicKey,
        stakingMint,
        rewardsMint,
        newFee
      );
      await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

      globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const resultFee = globalState.feeBasisPoints;
      expect(resultFee.toString()).eq(newFee.toString());
    });

    it("update fee (hacker)", async () => {
      const newFee = new BN(0); // 0.00%

      let globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const initialFee = globalState.feeBasisPoints;

      const ix = await stakingAdminApi.updateFeeInstruction(
        hacker.publicKey,
        stakingMint,
        rewardsMint,
        newFee
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], hacker, [hacker]),
        "Unauthorized access"
      );

      globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const resultFee = globalState.feeBasisPoints;
      expect(resultFee.toString()).eq(initialFee.toString());
    });

    it("update reward rate (admin)", async () => {
      let globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const initialRate = globalState.baseRate;
      const newRate = initialRate.mul(new BN(2));

      const ix = await stakingAdminApi.updateBaseRateInstruction(
        admin.publicKey,
        stakingMint,
        rewardsMint,
        newRate
      );
      await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

      globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const resultRate = globalState.baseRate;
      expect(resultRate.toString()).eq(newRate.toString());
    });

    it("update reward rate (hacker)", async () => {
      const newRate = new BN("2000000000000000000");

      let globalState = await program.account.globalState.fetch(
        globalStatePDA,
        "confirmed"
      );
      const initialRate = globalState.baseRate;

      const ix = await stakingAdminApi.updateBaseRateInstruction(
        hacker.publicKey,
        stakingMint,
        rewardsMint,
        newRate
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], hacker, [hacker]),
        "Unauthorized access"
      );
      const resultRate = globalState.baseRate;
      expect(resultRate.toString()).eq(initialRate.toString());
    });

    it("withdraw (admin)", async () => {
      const initialAdminBalance = Number(
        (await getAccount(provider.connection, adminStakingATA, "confirmed"))
          .amount
      );
      const initialPoolBalance = Number(
        (await getAccount(provider.connection, stakingPoolAccount, "confirmed"))
          .amount
      );
      expect(initialAdminBalance.toString()).eq("0");
      expect(initialPoolBalance.toString()).eq("100000000");

      const ix = await stakingAdminApi.withdrawAdminInstruction(
        admin.publicKey,
        admin.publicKey,
        stakingMint,
        new BN("50000000"),
        stakingMint,
        rewardsMint
      );
      await sendAndConfirmAs(provider.connection, [ix], admin, [admin]);

      const resultAdminBalance = Number(
        (await getAccount(provider.connection, adminStakingATA, "confirmed"))
          .amount
      );
      const resultPoolBalance = Number(
        (await getAccount(provider.connection, stakingPoolAccount, "confirmed"))
          .amount
      );
      expect(resultAdminBalance.toString()).eq("50000000");
      expect(resultPoolBalance.toString()).eq("50000000");
    });

    it("withdraw (hacker)", async () => {
      const initialHackerBalance = Number(
        (await getAccount(provider.connection, hackerStakingATA, "confirmed"))
          .amount
      );
      const initialPoolBalance = Number(
        (await getAccount(provider.connection, stakingPoolAccount, "confirmed"))
          .amount
      );
      expect(initialHackerBalance.toString()).eq("0");
      expect(initialPoolBalance.toString()).eq("50000000");

      const ix = await stakingAdminApi.withdrawAdminInstruction(
        hacker.publicKey,
        hacker.publicKey,
        stakingMint,
        new BN("50000000"),
        stakingMint,
        rewardsMint
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], hacker, [hacker]),
        "Unauthorized access"
      );

      const resultHackerBalance = Number(
        (await getAccount(provider.connection, hackerStakingATA, "confirmed"))
          .amount
      );
      const resultPoolBalance = Number(
        (await getAccount(provider.connection, stakingPoolAccount, "confirmed"))
          .amount
      );
      expect(resultHackerBalance.toString()).eq("0");
      expect(resultPoolBalance.toString()).eq("50000000");
    });
  });
}
