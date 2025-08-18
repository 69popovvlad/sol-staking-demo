import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { FC, useState, useMemo } from "react";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddress } from "@solana/spl-token";
import { BN } from "@coral-xyz/anchor";
import { useSolanaAdmin } from "../../providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { addAtaCreationIfNeeded } from "@/modules/solana/common/token/utils";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { checkAndCreateProxy } from "../../proxy/utils";

const InitializeStaking: FC = ({}) => {
  const programsContext = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const [isInitializing, setIsInitializing] = useState(false);
  const [stakingMint, setStakingMint] = useState<string>(
    programsContext.stakingMint.toBase58()
  );
  const [rewardsMint, setRewardsMint] = useState<string>(
    programsContext.rewardsMint.toBase58()
  );
  const [baseRate, setBaseRate] = useState<string>("0.1");
  const [bonusRate, setBonusRate] = useState<string>("0.01");
  const [bonusTargetAmount, setBonusTargetAmount] = useState<string>("100");
  const [bonusTargetTimeDiff, setBonusTargetTimeDiff] = useState<string>("1");
  const [withdrawalFee, setWithdrawalFee] = useState<string>("0.25");
  const [referralFeeBps, setReferralFeeBps] = useState<string>("1.5");
  const [txError, setTxError] = useState<string | null>(null);
  const [txSuccess, setTxSuccess] = useState<string | null>(null);

  const walletContext = useWallet();
  const { connection } = useConnection();

  // Calculate authority PDA
  const authorityPDA = useMemo(() => {
    try {
      if (!stakingMint || !rewardsMint) return null;
      const [pda] = solanaAdmin.stakingPdaApi.findAuthorityPDA(
        new PublicKey(stakingMint),
        new PublicKey(rewardsMint)
      );
      return pda.toBase58();
    } catch (error) {
      console.error("Error calculating authority PDA:", error);
      return null;
    }
  }, [stakingMint, rewardsMint, solanaAdmin.stakingPdaApi]);

  const handleInitializeStaking = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !walletContext.signTransaction ||
      !stakingMint ||
      !rewardsMint ||
      !baseRate
    )
      return;

    setIsInitializing(true);
    setTxError(null);
    setTxSuccess(null);

    try {
      // Preparing transaction
      const transaction = new Transaction();

      const proxyInstructions = await checkAndCreateProxy(solanaAdmin, programsContext.proxyOwner, programsContext.proxySeed);
      if (proxyInstructions.length > 0) {
        transaction.add(...proxyInstructions);
      }

      // Parse mints
      const stakingMintPubkey = new PublicKey(stakingMint);
      const rewardsMintPubkey = new PublicKey(rewardsMint);

      const [stakingAuthorityPDA] = solanaAdmin.stakingPdaApi.findAuthorityPDA(
        stakingMintPubkey,
        rewardsMintPubkey
      );

      // Calculate bonus and bonus rates in fixed-point 18 decimals
      // e.g., 0.1 % per day = 0.1 * 10^18 = 100,000,000,000,000,000
      const baseRatePerDay = parseFloat(baseRate);
      const baseRateBN = new BN(
        Math.floor(
          Math.floor((baseRatePerDay * 1e18) / (86400 * 100))
        ).toString()
      );

      const bonusRatePerDay = parseFloat(bonusRate);
      const bonusRateBN = new BN(
        Math.floor(
          Math.floor((bonusRatePerDay * 1e18) / (86400 * 100))
        ).toString()
      );

      const bonusTargetAmountBN = new BN(
        parseFloat(bonusTargetAmount) > 0
          ? Math.floor(
              parseFloat(bonusTargetAmount) *
                Math.pow(10, programsContext.stakingDecimals)
            )
          : 0
      );
      const bonusTargetTimeDiffInSec =
        Number(bonusTargetTimeDiff) * 24 * 60 * 60;

      // Calculate lockup period in seconds
      const withdrawalFeeBN = new BN(Number(withdrawalFee) * 1_000);

      const referralFeeBpsConverted = parseFloat(referralFeeBps) * 100;

      // Get the associated token accounts for the staking authority
      const stakingPoolAccount = await getAssociatedTokenAddress(
        stakingMintPubkey,
        stakingAuthorityPDA,
        true // allowOwnerOffCurve
      );

      // Check if staking pool account exists
      await addAtaCreationIfNeeded(
        transaction,
        connection,
        walletContext.publicKey,
        stakingPoolAccount,
        stakingAuthorityPDA,
        stakingMintPubkey
      );

      // Check if rewards pool account exists
      if (stakingMintPubkey.toBase58() != rewardsMintPubkey.toBase58()) {
        const rewardsPoolAccount = await getAssociatedTokenAddress(
          rewardsMintPubkey,
          stakingAuthorityPDA,
          true // allowOwnerOffCurve
        );

        await addAtaCreationIfNeeded(
          transaction,
          connection,
          walletContext.publicKey,
          rewardsPoolAccount,
          stakingAuthorityPDA,
          rewardsMintPubkey
        );
      }

      // Initialize the staking program
      console.log("Initializing staking program...");
      console.log("Base rate:", baseRateBN.toString());
      console.log("Bonus rate:", bonusRateBN.toString());
      console.log("Bonus target amount:", bonusTargetAmountBN.toString());
      console.log(
        "Bonus target time diff:",
        bonusTargetTimeDiffInSec.toString()
      );
      console.log("Withdrawal fee:", withdrawalFeeBN.toString());
      console.log("Referral fee bps:", referralFeeBpsConverted);

      // Create staking initialization instruction
      const initIx = await solanaAdmin.proxyStakingApi.initializeInstruction(
        walletContext.publicKey,
        programsContext.proxyOwner,
        walletContext.publicKey,
        programsContext.stakingMint,
        programsContext.rewardsMint,
        baseRateBN,
        bonusRateBN,
        bonusTargetAmountBN,
        bonusTargetTimeDiffInSec,
        withdrawalFeeBN,
        referralFeeBpsConverted
      );

      // Add initialization instruction to the transaction
      transaction.add(initIx);

      // Send the combined transaction with ATA creation + initialization
      const txResult = await sendTransaction(
        connection,
        transaction,
        walletContext
      );

      if (txResult.value.err) {
        throw new Error(
          `Failed to initialize staking: ${JSON.stringify(txResult.value.err)}`
        );
      }

      console.log("Staking program initialized successfully!");
      setTxSuccess(`Staking contract initialized successfully!`);
    } catch (error) {
      console.error("Error initializing staking:", error);
      setTxError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsInitializing(false);
    }
  };

  const isValidStakingMint = stakingMint && stakingMint.length > 0;
  const isValidRewardsMint = rewardsMint && rewardsMint.length > 0;
  const isValidRewardRate = baseRate && parseFloat(baseRate) >= 0;
  const canInitialize =
    !isInitializing &&
    isValidStakingMint &&
    isValidRewardsMint &&
    isValidRewardRate &&
    walletContext.publicKey;

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Initialize Staking Contract</h2>
      <div className="flex flex-col gap-3">
        {/* Add Authority PDA display at the top */}
        {authorityPDA && (
          <div className="flex flex-col gap-2 p-3 bg-black/[.03] dark:bg-white/[.03] rounded-lg">
            <label className="text-sm opacity-70">Authority PDA Address</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={authorityPDA}
                className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent font-mono text-sm"
                onClick={(e) => {
                  e.currentTarget.select();
                  navigator.clipboard.writeText(authorityPDA);
                }}
              />
              <button
                onClick={() => navigator.clipboard.writeText(authorityPDA)}
                className="px-3 py-2 rounded-md bg-black/[.05] dark:bg-white/[.06] hover:bg-black/[.08] dark:hover:bg-white/[.09] transition-colors"
                title="Copy to clipboard"
              >
                Copy
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="staking-mint" className="text-sm opacity-70">
            Staking Token Mint Address
          </label>
          <input
            id="staking-mint"
            type="text"
            placeholder="Enter staking token mint address"
            value={stakingMint}
            onChange={(e) => setStakingMint(e.target.value)}
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="rewards-mint" className="text-sm opacity-70">
            Rewards Token Mint Address
          </label>
          <input
            id="rewards-mint"
            type="text"
            placeholder="Enter rewards token mint address"
            value={rewardsMint}
            onChange={(e) => setRewardsMint(e.target.value)}
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="base-rate" className="text-sm opacity-70">
            Base Rate (% per day)
          </label>
          <input
            id="base-rate"
            type="number"
            placeholder="0.1"
            value={baseRate}
            onChange={(e) => setBaseRate(e.target.value)}
            min="0"
            step="0.0001"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1 means 1% per day
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="bonus-rate" className="text-sm opacity-70">
            Bonus Rate (% per day)
          </label>
          <input
            id="bonus-rate"
            type="number"
            placeholder="0.01"
            value={bonusRate}
            onChange={(e) => setBonusRate(e.target.value)}
            min="0"
            step="0.000001"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1 means 1% per day
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="bonus-target-amount" className="text-sm opacity-70">
            (Bonus) Min Stake
          </label>
          <input
            id="bonus-target-amount"
            type="number"
            placeholder="100"
            value={bonusTargetAmount}
            onChange={(e) => setBonusTargetAmount(e.target.value)}
            min="0"
            step="1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 100 means at least 100 staked tokens
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="bonus-target-time-diff"
            className="text-sm opacity-70"
          >
            (Bonus) Min Hold Time (in days)
          </label>
          <input
            id="bonus-target-time-diff"
            type="number"
            placeholder="1"
            value={bonusTargetTimeDiff}
            onChange={(e) => setBonusTargetTimeDiff(e.target.value)}
            min="0"
            step="0.1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1 means at least 1 day
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="withdrawal-fee" className="text-sm opacity-70">
            Withdrawal Fee
          </label>
          <input
            id="withdrawal-fee"
            type="number"
            placeholder="0"
            value={withdrawalFee}
            onChange={(e) => setWithdrawalFee(e.target.value)}
            min="0"
            step="1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">Example: 1 means 1% fee</span>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="referral-fee-bps" className="text-sm opacity-70">
            Referral Fee BPS (%)
          </label>
          <input
            id="referral-fee-bps"
            type="number"
            placeholder="0"
            value={referralFeeBps}
            onChange={(e) => setReferralFeeBps(e.target.value)}
            min="0"
            step="0.1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
          <span className="text-xs text-gray-500">
            Example: 1.5 means 1.5% of the claim
          </span>
        </div>

        <button
          onClick={handleInitializeStaking}
          disabled={!canInitialize}
          className={`
              rounded-full border border-solid transition-colors flex items-center justify-center
              ${
                canInitialize
                  ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                  : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
              }
              h-10 px-4 mt-4
            `}
        >
          {isInitializing
            ? "Initializing..."
            : walletContext.publicKey
              ? "Initialize Staking Contract"
              : "Connect Wallet"}
        </button>

        {txSuccess && (
          <div className="text-xs text-green-500 break-all mt-2">
            {txSuccess}
          </div>
        )}

        {txError && (
          <div className="text-xs text-red-500 break-all mt-2">
            Error: {txError}
          </div>
        )}
      </div>
    </div>
  );
};

export default InitializeStaking;
