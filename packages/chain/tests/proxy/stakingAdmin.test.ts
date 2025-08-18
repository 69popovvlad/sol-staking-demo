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
  expectErrorIncludes,
  getBalance,
  getOrCreateMint,
  mintTokens,
} from "../utils";
import { Staking } from "../../target/types/staking";
import { Proxy } from "../../target/types/proxy";
import { expect } from "chai";
import { describe, it, before } from "mocha";
import {
  ProxyApi,
  ProxyPdaApi,
  ProxyStakingApi,
  StakingPdaApi,
  StakingUserApi,
} from "../../src";
import { sendAndConfirmAs } from "../../src/utils/send";

export function stakingAdmin() {
  describe("only admin methods", () => {
    const provider = AnchorProvider.env();
    setProvider(provider);

    const stakingProgram = workspace.Staking as Program<Staking>;
    const proxyProgram = workspace.Proxy as Program<Proxy>;

    const proxyApi = new ProxyApi(provider, proxyProgram);
    const proxyPdaApi = new ProxyPdaApi(provider, proxyProgram);
    const proxyStakingApi = new ProxyStakingApi(provider, proxyProgram);
    const stakingUserApi = new StakingUserApi(provider, stakingProgram);
    const stakingPdaApi = new StakingPdaApi(provider, stakingProgram);

    const pdaSeed = web3.Keypair.generate();
    const owner = web3.Keypair.generate();
    const manager = web3.Keypair.generate();

    let stakingMint: web3.PublicKey;
    let rewardsMint: web3.PublicKey;

    let ownerStakingATA: web3.PublicKey;
    let ownerRewardsATA: web3.PublicKey;
    let managerStakingATA: web3.PublicKey;
    let managerRewardsATA: web3.PublicKey;

    // Staking
    let stakingGlobalStatePDA: web3.PublicKey;
    let stakingAuthorityPDA: web3.PublicKey;
    let stakingPoolAccount: web3.PublicKey;
    let rewardsPoolAccount: web3.PublicKey;

    before(async () => {
      // Airdrop SOL to ...
      for (let user of [owner, manager]) {
        const airdropSignature = await provider.connection.requestAirdrop(
          user.publicKey,
          10 * web3.LAMPORTS_PER_SOL
        );
        await provider.connection.confirmTransaction(
          {
            signature: airdropSignature,
          } as web3.TransactionConfirmationStrategy,
          "confirmed"
        );
      }

      stakingMint = await getOrCreateMint(provider, owner, 6);
      rewardsMint = await getOrCreateMint(provider, owner, 6);

      ownerStakingATA = await createAtaAndGet(
        provider.connection,
        stakingMint,
        owner.publicKey,
        owner
      );

      ownerRewardsATA = await createAtaAndGet(
        provider.connection,
        rewardsMint,
        owner.publicKey,
        owner
      );

      managerStakingATA = await createAtaAndGet(
        provider.connection,
        stakingMint,
        manager.publicKey,
        owner
      );

      managerRewardsATA = await createAtaAndGet(
        provider.connection,
        rewardsMint,
        manager.publicKey,
        owner
      );

      // Use instruction-based initialization for proxy
      const proxyInitIx = await proxyApi.initializeInstruction(owner.publicKey);
      await sendAndConfirmAs(provider.connection, [proxyInitIx], owner, [
        owner,
      ]);

      const pdaSeed = web3.Keypair.generate();
      const createManagedPdaIx = await proxyApi.createManagedPdaInstruction(
        owner.publicKey,
        pdaSeed.publicKey
      );
      await sendAndConfirmAs(provider.connection, [createManagedPdaIx], owner, [
        owner,
      ]);

      const stakingInitIx = await proxyStakingApi.initializeInstruction(
        owner.publicKey,
        owner.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        new BN("100000000000000000"),
        new BN("0"),
        new BN("100000000"),
        2592000,
        new BN(25),
        2000
      );
      await sendAndConfirmAs(provider.connection, [stakingInitIx], owner, [
        owner,
      ]);

      [stakingGlobalStatePDA] = stakingPdaApi.findGlobalStatePDA(
        stakingMint,
        rewardsMint
      );
      [stakingAuthorityPDA] = stakingPdaApi.findAuthorityPDA(
        stakingMint,
        rewardsMint
      );

      // Create pool's token accounts
      stakingPoolAccount = await createAtaAndGet(
        provider.connection,
        stakingMint,
        stakingAuthorityPDA,
        owner,
        true // allowOwnerOffCurve
      );
      rewardsPoolAccount = await createAtaAndGet(
        provider.connection,
        rewardsMint,
        stakingAuthorityPDA,
        owner,
        true // allowOwnerOffCurve
      );
    });

    it("update fee (owner)", async () => {
      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const newFee = stakingGlobalState.feeBasisPoints.mul(new BN(2));

      const ix = await proxyStakingApi.updateFeeInstruction(
        owner.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newFee
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.feeBasisPoints.toString()).eq(
        newFee.toString()
      );
    });

    it("update fee (with manager)", async () => {
      await setManager(manager.publicKey);

      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const newFee = stakingGlobalState.feeBasisPoints.mul(new BN(2));

      const ix = await proxyStakingApi.updateFeeInstruction(
        manager.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newFee
      );
      await sendAndConfirmAs(provider.connection, [ix], manager, [manager]);

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.feeBasisPoints.toString()).eq(
        newFee.toString()
      );
    });

    it("update fee (with manager - fail)", async () => {
      await setManager(null);

      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const initialFee = stakingGlobalState.feeBasisPoints;
      const newFee = initialFee.mul(new BN(2));

      const ix = await proxyStakingApi.updateFeeInstruction(
        manager.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newFee
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], manager, [manager]),
        "Unauthorized action"
      );

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.feeBasisPoints.toString()).eq(
        initialFee.toString()
      );
    });

    it("update reward rate (owner)", async () => {
      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const newRate = stakingGlobalState.baseRate.mul(new BN(2));

      const ix = await proxyStakingApi.updateBaseRateInstruction(
        owner.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newRate
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.baseRate.toString()).eq(newRate.toString());
    });

    it("update reward rate (with manager)", async () => {
      await setManager(manager.publicKey);

      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const newRate = stakingGlobalState.baseRate.mul(new BN(2));

      const ix = await proxyStakingApi.updateBaseRateInstruction(
        manager.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newRate
      );
      await sendAndConfirmAs(provider.connection, [ix], manager, [manager]);

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.baseRate.toString()).eq(newRate.toString());
    });

    it("update reward rate (with manager - fail)", async () => {
      await setManager(null);

      let stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );
      const initialRate = stakingGlobalState.baseRate;
      const newRate = initialRate.mul(new BN(2));

      const ix = await proxyStakingApi.updateBaseRateInstruction(
        manager.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newRate
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], manager, [manager]),
        "Unauthorized action"
      );

      stakingGlobalState = await stakingProgram.account.globalState.fetch(
        stakingGlobalStatePDA,
        "confirmed"
      );

      expect(stakingGlobalState.baseRate.toString()).eq(initialRate.toString());
    });

    it("update user referral fee (owner)", async () => {
      const newUser = await createNewUser(
        provider,
        owner,
        stakingMint,
        rewardsMint,
        100_000_000,
        0
      );

      await depositWithUser(newUser.user, new BN(100_000_000));

      const newFee = 4000;

      const ix = await proxyStakingApi.updateReferrerFeeBpsInstruction(
        owner.publicKey,
        owner.publicKey,
        owner.publicKey,
        stakingMint,
        rewardsMint,
        newUser.user.publicKey,
        newFee
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      const userInfo = await stakingPdaApi.getUserStateInfo(
        newUser.user.publicKey,
        stakingMint,
        rewardsMint
      );

      const referrerInfo = await stakingPdaApi.getReferrerStateInfo(
        userInfo.referrer,
        stakingMint,
        rewardsMint
      );

      expect(referrerInfo.feeBps).eq(newFee);
    });

    it("claim referrer rewards (owner)", async () => {
      // Create a new user with referrer
      const newUser = await createNewUser(
        provider,
        owner,
        stakingMint,
        rewardsMint,
        100_000_000,
        0
      );

      // Deposit tokens to generate rewards
      await depositWithUser(newUser.user, new BN(100_000_000));

      // Wait some time to accumulate rewards (simulate time passage)
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Get referrer info before claiming
      const userInfo = await stakingPdaApi.getUserStateInfo(
        newUser.user.publicKey,
        stakingMint,
        rewardsMint
      );

      const referrerBalanceBefore = await getBalance(
        provider.connection,
        userInfo.referrer,
        rewardsMint
      );

      // Claim referrer rewards
      const ix = await proxyStakingApi.claimReferrerRewardsInstruction(
        owner.publicKey,
        owner.publicKey,
        newUser.user.publicKey,
        stakingMint,
        rewardsMint
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      // Check that referrer received rewards
      const referrerBalanceAfter = await getBalance(
        provider.connection,
        userInfo.referrer,
        rewardsMint
      );

      expect(referrerBalanceAfter.gt(referrerBalanceBefore)).to.be.true;
    });

    it("withdraw (owner)", async () => {
      await mintTokens(
        provider.connection,
        stakingMint,
        stakingPoolAccount,
        owner,
        30_000_000
      );
      const initialOwnerBalance = await getBalance(
        provider.connection,
        owner.publicKey,
        stakingMint
      );
      const initialPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );

      const ix = await proxyStakingApi.withdrawAdminInstruction(
        owner.publicKey,
        owner.publicKey,
        owner.publicKey,
        stakingMint,
        initialPoolBalance,
        stakingMint,
        rewardsMint
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      const resultOwnerBalance = await getBalance(
        provider.connection,
        owner.publicKey,
        stakingMint
      );
      const resultPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );
      expect(resultOwnerBalance.toString()).eq(
        initialOwnerBalance.add(initialPoolBalance).toString()
      );
      expect(resultPoolBalance.toString()).eq("0");
    });

    it("withdraw (with manager)", async () => {
      await setManager(manager.publicKey);

      await mintTokens(
        provider.connection,
        stakingMint,
        stakingPoolAccount,
        owner,
        30_000_000
      );
      const initialManagerBalance = await getBalance(
        provider.connection,
        manager.publicKey,
        stakingMint
      );
      const initialPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );

      const ix = await proxyStakingApi.withdrawAdminInstruction(
        manager.publicKey,
        owner.publicKey,
        manager.publicKey,
        stakingMint,
        initialPoolBalance,
        stakingMint,
        rewardsMint
      );
      await sendAndConfirmAs(provider.connection, [ix], manager, [manager]);

      const resultManagerBalance = await getBalance(
        provider.connection,
        manager.publicKey,
        stakingMint
      );
      const resultPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );
      expect(resultManagerBalance.toString()).eq(
        initialManagerBalance.add(initialPoolBalance).toString()
      );
      expect(resultPoolBalance.toString()).eq("0");
    });

    it("withdraw (with manager - fail)", async () => {
      await setManager(null);

      await mintTokens(
        provider.connection,
        stakingMint,
        stakingPoolAccount,
        owner,
        30_000_000
      );
      const initialManagerBalance = await getBalance(
        provider.connection,
        manager.publicKey,
        stakingMint
      );
      const initialPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );

      const ix = await proxyStakingApi.withdrawAdminInstruction(
        manager.publicKey,
        owner.publicKey,
        manager.publicKey,
        stakingMint,
        initialPoolBalance,
        stakingMint,
        rewardsMint
      );
      await expectErrorIncludes(
        sendAndConfirmAs(provider.connection, [ix], manager, [manager]),
        "Unauthorized action"
      );

      const resultManagerBalance = await getBalance(
        provider.connection,
        manager.publicKey,
        stakingMint
      );
      const resultPoolBalance = await getBalance(
        provider.connection,
        stakingAuthorityPDA,
        stakingMint,
        true
      );
      expect(resultManagerBalance.toString()).eq(
        initialManagerBalance.toString()
      );
      expect(resultPoolBalance.toString()).eq(initialPoolBalance.toString());
    });

    async function setManager(newManager: web3.PublicKey | null) {
      const ix = await proxyApi.setManagerInstruction(
        owner.publicKey,
        owner.publicKey,
        newManager
      );
      await sendAndConfirmAs(provider.connection, [ix], owner, [owner]);

      const [governancePDA] = proxyPdaApi.findGovernanceStatePDA(
        owner.publicKey
      );
      const governanceState = await proxyProgram.account.proxyGovernance.fetch(
        governancePDA,
        "confirmed"
      );
      expect(governanceState).not.be.null;
      expect(governanceState.manager?.toString()).eq(newManager?.toString());
    }

    async function depositWithUser(user: web3.Keypair, stakingAmount: BN) {
      const userATA_staking = await createAtaAndGet(
        provider.connection,
        stakingMint,
        user.publicKey,
        manager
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
        owner.publicKey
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
  });
}
