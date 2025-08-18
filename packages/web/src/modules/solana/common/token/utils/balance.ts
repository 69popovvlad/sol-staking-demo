import {
  getAccount,
  getAssociatedTokenAddress,
  getMint,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";

export async function checkTokenBalance(
  connection: Connection,
  tokenAddress: PublicKey,
  wallet: PublicKey,
  raw: boolean = false
): Promise<string> {
  if (!tokenAddress) throw new Error("Wallet or token address is invalid");

  const mint = new PublicKey(tokenAddress);

  // Get the associated token account address for the sender
  // and token mint info to get deicmals below
  const [senderAta, mintInfo] = await Promise.all([
    getAssociatedTokenAddress(mint, wallet, true, TOKEN_PROGRAM_ID),
    getMint(connection, mint),
  ]);

  // Check if the account exists
  const accountInfo = await connection.getAccountInfo(senderAta);

  if (accountInfo) {
    // Get token account info
    const tokenAccount = await getAccount(connection, senderAta);
    // Format the balance with proper decimals
    const balance = raw
      ? Number(tokenAccount.amount)
      : Number(tokenAccount.amount) / Math.pow(10, mintInfo.decimals);
    return balance.toString();
  } else {
    return "0";
  }
}
