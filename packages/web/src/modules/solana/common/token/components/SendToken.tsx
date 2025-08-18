import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { FC, useState, useEffect } from "react";
import {
  PublicKey,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAssociatedTokenAddress,
  getMint,
} from "@solana/spl-token";
import { addAtaCreationIfNeeded, checkTokenBalance } from "../utils";
import { sendTransaction } from "../../wallet/utils";

// NATIVE SOL mint address constant
const SOL_MINT_ADDRESS = "So11111111111111111111111111111111111111111";

const SendToken: FC = ({}) => {
  const [isSending, setIsSending] = useState(false);
  const [isCheckingToken, setIsCheckingToken] = useState(false);
  const [tokenAddress, setTokenAddress] = useState<string>("");
  const [tokenDecimals, setTokenDecimals] = useState<number>(6);
  const [recipientAddress, setRecipientAddress] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [tokenBalance, setTokenBalance] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [txSuccess, setTxSuccess] = useState<string | null>(null);

  const walletContext = useWallet();
  const { connection } = useConnection();

  const isNativeSol = tokenAddress === SOL_MINT_ADDRESS;

  // Check token balance whenever tokenAddress changes or after a successful transfer
  const handleCheckTokenBalance = async () => {
    if (!walletContext.connected || !walletContext.publicKey || !tokenAddress)
      return;

    if (isNativeSol) {
      // Handle SOL balance check
      const balance = await connection.getBalance(walletContext.publicKey);
      setTokenBalance((balance / LAMPORTS_PER_SOL).toString());
    } else {
      // Handle SPL token balance check
      const balance = await checkTokenBalance(
        connection,
        new PublicKey(tokenAddress),
        walletContext.publicKey
      );
      setTokenBalance(balance);
    }
  };

  // Check token decimals whenever tokenAddress changes or after a successful transfer
  const handleCheckTokenDecimals = async () => {
    if (!walletContext.connected || !walletContext.publicKey || !tokenAddress)
      return;

    if (isNativeSol) {
      setTokenDecimals(9);
    } else {
      // Check if the account exists
      const accountInfo = await getMint(
        connection,
        new PublicKey(tokenAddress)
      );

      setTokenDecimals(accountInfo.decimals);
    }
  };

  // Check balance and decimals when token address changes or wallet connects
  useEffect(() => {
    try {
      setIsCheckingToken(true);

      handleCheckTokenBalance();
      handleCheckTokenDecimals();
    } catch (error) {
      console.error("Error checking token info:", error);
    } finally {
      setIsCheckingToken(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenAddress, walletContext]);

  const handleSendToken = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !walletContext.signTransaction ||
      !tokenAddress ||
      !recipientAddress ||
      !amount ||
      parseFloat(amount) <= 0
    )
      return;

    setIsSending(true);
    setTxError(null);
    setTxSuccess(null);

    try {
      // Validate addresses
      const recipient = new PublicKey(recipientAddress);
      const transaction = new Transaction();

      if (isNativeSol) {
        // Handle native SOL transfer
        const transferAmount = parseFloat(amount) * LAMPORTS_PER_SOL;

        transaction.add(
          SystemProgram.transfer({
            fromPubkey: walletContext.publicKey,
            toPubkey: recipient,
            lamports: transferAmount,
          })
        );
      } else {
        // Handle SPL token transfer
        const mint = new PublicKey(tokenAddress);

        // Get the associated token account addresses
        const senderAta = await getAssociatedTokenAddress(
          mint,
          walletContext.publicKey,
          true,
          TOKEN_PROGRAM_ID
        );

        const recipientAta = await getAssociatedTokenAddress(
          mint,
          recipient,
          true,
          TOKEN_PROGRAM_ID
        );

        // Check if the recipient's ATA exists
        // If the recipient's ATA doesn't exist, add instruction to create it
        await addAtaCreationIfNeeded(
          transaction,
          connection,
          walletContext.publicKey,
          recipientAta,
          recipient,
          mint
        );

        // Convert amount to the correct decimal representation
        const transferAmount = parseFloat(amount) * Math.pow(10, tokenDecimals);

        // Add transfer instruction
        transaction.add(
          createTransferInstruction(
            senderAta, // source
            recipientAta, // destination
            walletContext.publicKey, // owner
            transferAmount, // amount
            [], // multiSigners
            TOKEN_PROGRAM_ID
          )
        );
      }

      // Send transaction
      const confirmation = await sendTransaction(
        connection,
        transaction,
        walletContext
      );

      if (confirmation.value.err) {
        console.error("Transaction error:", confirmation.value.err);
        setTxError(
          `Transaction error: ${JSON.stringify(confirmation.value.err)}`
        );
      } else {
        console.log("Transaction confirmed!");
        setTxSuccess(
          `Successfully sent ${amount} ${isNativeSol ? "SOL" : "tokens"} to ${recipientAddress}`
        );
        // Check token balance after successful transfer
        await handleCheckTokenBalance();
        // Reset form
        setAmount("");
      }
    } catch (error) {
      console.error("Error sending tokens:", error);
      setTxError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsSending(false);
    }
  };

  const isValidAmount = amount && parseFloat(amount) > 0;
  const isValidRecipient = recipientAddress && recipientAddress.length > 0;
  const isValidToken = tokenAddress && tokenAddress.length > 0;
  const canSend =
    !isSending &&
    isValidAmount &&
    isValidRecipient &&
    isValidToken &&
    walletContext.publicKey;

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Send Tokens</h2>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="token-address" className="text-sm opacity-70">
            Token Address
          </label>
          <input
            id="token-address"
            type="text"
            placeholder="Enter token mint address"
            value={tokenAddress}
            onChange={(e) => setTokenAddress(e.target.value)}
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        {tokenAddress && (
          <div className="mt-2 p-3 bg-black/[.03] dark:bg-white/[.03] rounded-md">
            <div className="flex justify-between items-center">
              <span className="text-sm opacity-70">
                Your {isNativeSol ? "SOL" : "Token"} Balance:
              </span>
              <div className="flex items-center">
                {isCheckingToken ? (
                  <span className="text-sm italic">Loading...</span>
                ) : (
                  <span className="font-medium">
                    {tokenBalance !== null ? tokenBalance : "N/A"}
                  </span>
                )}
                <button
                  onClick={handleCheckTokenBalance}
                  disabled={isCheckingToken || !tokenAddress}
                  className="ml-2 text-xs p-1 rounded bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>
        )}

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

        <div className="flex flex-col gap-2">
          <label htmlFor="send-amount" className="text-sm opacity-70">
            Amount to Send
          </label>
          <input
            id="send-amount"
            type="number"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0"
            step="0.000001"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <button
          onClick={handleSendToken}
          disabled={!canSend}
          className={`
              rounded-full border border-solid transition-colors flex items-center justify-center
              ${
                canSend
                  ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                  : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
              }
              h-10 px-4 mt-4
            `}
        >
          {isSending
            ? "Processing..."
            : walletContext.connected && walletContext.publicKey
              ? `Send ${isNativeSol ? "SOL" : "Tokens"}`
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

export default SendToken;
