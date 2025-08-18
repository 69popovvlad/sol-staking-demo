import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { FC, useState, useEffect } from "react";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  getAccount,
} from "@solana/spl-token";
import { addAtaCreationIfNeeded } from "@/modules/solana/common/token/utils";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { useSolanaAdmin } from "../../providers/components/SolanaAdminProvider";
import { checkAndCreateProxy } from "../../proxy/utils";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";

const MintTokenAmount: FC = ({}) => {
  const [isMinting, setIsMinting] = useState(false);
  const [mintInput, setMintInput] = useState<string>("");
  const [mintDecimals, setMintDecimals] = useState<number>(6);
  const [recipientAddress, setRecipientAddress] = useState<string>("");
  const [txError, setTxError] = useState<string | null>(null);
  const [amount, setAmount] = useState<string>("");
  const [tokenBalance, setTokenBalance] = useState<string | null>(null);
  const [isCheckingBalance, setIsCheckingBalance] = useState(false);

  const walletContext = useWallet();
  const { connection } = useConnection();
  const solanaAdmin = useSolanaAdmin();
  const { proxyOwner, proxySeed } = useProgramsContext();

  // Check token balance whenever mintInput changes or after a successful mint
  const checkTokenBalance = async () => {
    if (!recipientAddress || !mintInput) return;

    try {
      setIsCheckingBalance(true);
      const mint = new PublicKey(mintInput);

      // Get the associated token account address
      const ata = await getAssociatedTokenAddress(
        mint,
        new PublicKey(recipientAddress),
        true,
        TOKEN_PROGRAM_ID
      );

      // Check if the account exists
      const accountInfo = await connection.getAccountInfo(ata);

      if (accountInfo) {
        // Get token account info
        const tokenAccount = await getAccount(connection, ata);
        // Format the balance with proper decimals
        const balance =
          Number(tokenAccount.amount) / Math.pow(10, mintDecimals);
        setTokenBalance(balance.toString());
      } else {
        setTokenBalance("0");
      }
    } catch (error) {
      console.error("Error checking token balance:", error);
      setTokenBalance("Error");
    } finally {
      setIsCheckingBalance(false);
    }
  };

  // Check balance when mint address changes or wallet connects
  useEffect(() => {
    checkTokenBalance();

    // Refresh data periodically
    const intervalId = setInterval(checkTokenBalance, 2_000);
    return () => clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mintInput, walletContext]);

  const handleMintAmount = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !walletContext.signTransaction ||
      !mintInput
    )
      return;

    setIsMinting(true);
    setTxError(null);

    try {
      // Preparing transaction
      const transaction = new Transaction();

      const proxyInstructions = await checkAndCreateProxy(
        solanaAdmin,
        proxyOwner,
        proxySeed
      );
      if (proxyInstructions.length > 0) {
        transaction.add(...proxyInstructions);
      }

      const recipient = new PublicKey(recipientAddress);
      const mint = new PublicKey(mintInput);

      // Get the associated token account address
      const ata = await getAssociatedTokenAddress(
        mint,
        recipient,
        true,
        TOKEN_PROGRAM_ID
      );

      // Check if the ATA exists
      // If the ATA doesn't exist, add instruction to create it
      await addAtaCreationIfNeeded(
        transaction,
        connection,
        walletContext.publicKey,
        ata,
        recipient,
        mint
      );

      // Add proxy mintTo instruction
      const proxyAuthority = walletContext.publicKey;
      const mintToIx = await solanaAdmin.proxyMintApi.mintToInstruction(
        proxyAuthority,
        proxyOwner,
        mint,
        ata,
        BigInt(Number(amount) * Math.pow(10, mintDecimals))
      );
      transaction.add(mintToIx);

      // Send the transaction (wallet signs)
      const result = await sendTransaction(
        connection,
        transaction,
        walletContext
      );
      if (result.value.err) {
        setTxError(`Mint error: ${JSON.stringify(result.value.err)}`);
        setIsMinting(false);
        return;
      }

      await checkTokenBalance();
    } catch (error) {
      setTxError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsMinting(false);
    }
  };

  const canMintAmount =
    !isMinting &&
    amount &&
    parseFloat(amount) > 0 &&
    walletContext.publicKey &&
    mintInput &&
    recipientAddress;

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Mint Token Amount</h2>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="mint-address" className="text-sm opacity-70">
            Mint Address
          </label>
          <input
            id="mint-address"
            type="text"
            placeholder="Enter mint address"
            value={mintInput}
            onChange={(e) => setMintInput(e.target.value)}
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="mint-decimals" className="text-sm opacity-70">
            Token Decimals
          </label>
          <input
            id="mint-decimals"
            type="number"
            placeholder="6"
            value={mintDecimals}
            onChange={(e) => setMintDecimals(e.target.valueAsNumber)}
            min="1"
            step="1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-3">
          <label htmlFor="mint-amount" className="text-sm opacity-70">
            Amount to Mint
          </label>
          <input
            id="mint-amount"
            type="number"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0"
            step="0.000001"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="recipient-address" className="text-sm opacity-70">
            Recipient Address
          </label>
          <input
            id="recipient-address"
            type="text"
            placeholder="Enter recipient wallet address"
            value={recipientAddress}
            onChange={(e) => setRecipientAddress(e.target.value)}
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <button
          onClick={handleMintAmount}
          disabled={!canMintAmount}
          className={`
          rounded-full border border-solid transition-colors flex items-center justify-center
          ${
            canMintAmount
              ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
              : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
          }
          h-10 px-4 mt-2
        `}
        >
          {isMinting
            ? "Processing..."
            : walletContext.connected && walletContext.publicKey
              ? "Mint Amount"
              : "Connect Wallet"}
        </button>

        {txError && (
          <div className="text-xs text-red-500 break-all mt-2">
            Error: {txError}
          </div>
        )}

        {/* Token Balance Display */}
        {mintInput && (
          <div className="mt-4 p-3 bg-black/[.03] dark:bg-white/[.03] rounded-md">
            <div className="flex justify-between items-center">
              <span className="text-sm opacity-70">Your Token Balance:</span>
              <div className="flex items-center">
                {isCheckingBalance ? (
                  <span className="text-sm italic">Loading...</span>
                ) : (
                  <span className="font-medium">
                    {tokenBalance !== null ? tokenBalance : "N/A"}
                  </span>
                )}
                <button
                  onClick={checkTokenBalance}
                  disabled={isCheckingBalance || !mintInput}
                  className="ml-2 text-xs p-1 rounded bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MintTokenAmount;
