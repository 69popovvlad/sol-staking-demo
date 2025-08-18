import { AnchorProvider, web3 } from "@coral-xyz/anchor";
import { createAtaAndGet, mintTokens } from "./token";

export async function createNewUser(
  provider: AnchorProvider,
  authority: web3.Keypair,
  tokenMintA: web3.PublicKey,
  tokenMintB: web3.PublicKey,
  mintAmountA: number,
  mintAmountB: number
) {
  const user = web3.Keypair.generate();
  let userATA_A: web3.PublicKey;
  let userATA_B: web3.PublicKey;

  // Airdrop SOL to ...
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

  userATA_A = await createAtaAndGet(
    provider.connection,
    tokenMintA,
    user.publicKey,
    user
  );

  userATA_B = await createAtaAndGet(
    provider.connection,
    tokenMintB,
    user.publicKey,
    user
  );

  await mintTokens(
    provider.connection,
    tokenMintA,
    userATA_A,
    authority,
    mintAmountA
  );
  await mintTokens(
    provider.connection,
    tokenMintB,
    userATA_B,
    authority,
    mintAmountB
  );

  return {
    user,
    userATA_A,
    userATA_B,
  };
}
