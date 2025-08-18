import { AnchorProvider, BN, web3 } from "@coral-xyz/anchor";
import {
  createMint,
  getAccount,
  getAssociatedTokenAddress,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";

/**
 * Creates a new mint and returns its PublicKey.
 */
export async function createMintAndGet(
  provider: AnchorProvider,
  payer: web3.Signer,
  decimals = 0,
  keypair = web3.Keypair.generate()
): Promise<web3.PublicKey> {
  const mint = await createMint(
    provider.connection,
    payer,
    payer.publicKey,
    null,
    decimals,
    keypair
  );
  return mint;
}

/**
 * Creates a new mint if it's not exist and returns its PublicKey.
 */
export async function getOrCreateMint(
  provider: AnchorProvider,
  payer: web3.Signer,
  decimals: number,
  mintAuthorityKeypair?: web3.Keypair
): Promise<web3.PublicKey> {
  let mintPublicKey: web3.PublicKey;
  if (mintAuthorityKeypair) {
    mintPublicKey = mintAuthorityKeypair.publicKey;
  } else {
    mintPublicKey = web3.Keypair.generate().publicKey;
  }

  const mintInfo = await provider.connection.getAccountInfo(mintPublicKey);
  if (mintInfo !== null) {
    return mintPublicKey;
  } else {
    return await createMintAndGet(
      provider,
      payer,
      decimals,
      mintAuthorityKeypair
    );
  }
}

/**
 * Creates or retrieves an associated token account and returns its PublicKey.
 */
export async function createAtaAndGet(
  connection: web3.Connection,
  mint: web3.PublicKey,
  owner: web3.PublicKey,
  payer: web3.Signer,
  allowOwnerOffCurve?: boolean
): Promise<web3.PublicKey> {
  const ata = await getOrCreateAssociatedTokenAccount(
    connection,
    payer,
    mint,
    owner,
    allowOwnerOffCurve
  );
  return ata.address;
}

/**
 * Mints specified tokens to a destination account.
 */
export async function mintTokens(
  connection: web3.Connection,
  mint: web3.PublicKey,
  destination: web3.PublicKey,
  authority: web3.Keypair,
  amount: number
) {
  await mintTo(
    connection,
    authority,
    mint,
    destination,
    authority.publicKey,
    amount
  );
}

/** Get balance for owner with already created ATA */
export async function getBalance(
  connection: Connection,
  owner: PublicKey,
  tokenMint: PublicKey,
  allowOwnerOffCurve = false
) {
  const ata = await getAssociatedTokenAddress(
    tokenMint,
    owner,
    allowOwnerOffCurve
  );
  return new BN((await getAccount(connection, ata)).amount.toString());
}
