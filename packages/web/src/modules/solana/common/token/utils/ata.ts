import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  getAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";

export async function addAtaCreationIfNeeded(
  tx: Transaction,
  connection: Connection,
  payer: PublicKey,
  associatedToken: PublicKey,
  owner: PublicKey,
  mint: PublicKey,
  tokenProgramId = TOKEN_PROGRAM_ID,
  associatedTokenProgramId = ASSOCIATED_TOKEN_PROGRAM_ID
) {
  // Check if the token accounts exist
  try {
    await getAccount(connection, associatedToken);
    console.log("Token account already exists");
  } catch {
    console.log("Creating token account");
    tx.add(
      createAssociatedTokenAccountInstruction(
        payer,
        associatedToken,
        owner,
        mint,
        tokenProgramId,
        associatedTokenProgramId
      )
    );
  }
}
