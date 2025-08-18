import { WalletContextState } from "@solana/wallet-adapter-react";
import { Connection, Keypair, Transaction } from "@solana/web3.js";
import toast from "react-hot-toast";

export async function sendTransaction(
  connection: Connection,
  transaction: Transaction,
  walletContext: WalletContextState,
  authorityToPartialSign?: Keypair
) {
  const toastId = toast.loading("Preparing transaction...");
  try {
    // Set the fee payer
    transaction.feePayer = walletContext.publicKey!;

    // Get the recent blockhash with explicit commitment
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash("confirmed");
    transaction.recentBlockhash = blockhash;
    console.log("Fresh blockhash:", blockhash);
    console.log("Last valid block height:", lastValidBlockHeight);

    // Sign the transaction with the mint keypair first
    if (authorityToPartialSign) {
      transaction.partialSign(authorityToPartialSign);
    }

    // Have the wallet sign the transaction
    console.log("Requesting wallet signature...");
    toast.loading("Please confirm the transaction in your wallet...", {
      id: toastId,
    });
    const signedTx = await walletContext.signTransaction!(transaction);
    console.log("Transaction signed by wallet");

    // Send the fully signed transaction to the network
    console.log("Sending transaction...");
    toast.loading("Sending transaction...", { id: toastId });
    const txid = await connection.sendRawTransaction(signedTx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    console.log("Transaction sent, txid:", txid);

    // Wait for confirmation
    console.log("Waiting for confirmation...");
    toast.loading("Waiting for confirmation...", { id: toastId });
    const confirmation = await connection.confirmTransaction({
      signature: txid,
      blockhash: blockhash,
      lastValidBlockHeight: lastValidBlockHeight,
    });

    if (confirmation.value.err) {
      throw new Error(
        `Transaction failed: ${JSON.stringify(confirmation.value.err)}`
      );
    }

    toast.success("Transaction confirmed successfully!", { id: toastId });
    return confirmation;
  } catch (error) {
    console.error("Transaction error:", error);
    toast.error(error instanceof Error ? error.message : "Transaction failed", {
      id: toastId,
    });
    throw error;
  }
}
