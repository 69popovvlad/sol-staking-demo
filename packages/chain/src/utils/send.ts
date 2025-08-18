import { AnchorProvider } from "@coral-xyz/anchor";
import {
  PublicKey,
  Signer,
  Transaction,
  TransactionConfirmationStrategy,
  TransactionInstruction,
  TransactionInstructionCtorFields,
  Connection,
  Keypair,
  sendAndConfirmTransaction,
  ConfirmOptions,
} from "@solana/web3.js";

export async function sendAndConfirm(
  provider: AnchorProvider,
  instructions: Array<
    Transaction | TransactionInstruction | TransactionInstructionCtorFields
  >,
  feePayer: PublicKey,
  signers: Array<Signer>
) {
  const tx = new Transaction();
  tx.add(
    ...instructions.map((ix) =>
      ix instanceof Transaction ? ix : toTransactionInstruction(ix)
    )
  );

  tx.feePayer = feePayer;
  tx.recentBlockhash = (
    await provider.connection.getLatestBlockhash()
  ).blockhash;

  const sig = await provider.sendAndConfirm(tx, signers);
  const txHash = await provider.connection.confirmTransaction(
    {
      signature: sig,
    } as TransactionConfirmationStrategy,
    "confirmed"
  );

  return txHash;
}

function toTransactionInstruction(
  ix: TransactionInstruction | TransactionInstructionCtorFields
): TransactionInstruction {
  if (ix instanceof TransactionInstruction) {
    return ix;
  }
  return new TransactionInstruction(ix);
}

/**
 * Send a transaction as any Keypair (fee payer), with any set of signers.
 */
export async function sendAndConfirmAs(
  connection: Connection,
  instructions: Array<
  Transaction | TransactionInstruction | TransactionInstructionCtorFields
  >,
  feePayer: Keypair,
  signers: Signer[] = [],
  opts: ConfirmOptions = { commitment: "confirmed" }
) {
  const tx = new Transaction();
  tx.add(...instructions);
  tx.feePayer = feePayer.publicKey;
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  tx.sign(feePayer, ...signers);
  const txid = await sendAndConfirmTransaction(
    connection,
    tx,
    [feePayer, ...signers],
    opts
  );
  return txid;
}
