import { Commitment, Connection } from "@solana/web3.js";

export async function getBlockTime(
  connection: Connection,
  commitment?: Commitment
): Promise<number | null> {
  // Get the block height from the blockhash
  const blockHeight = await connection.getBlockHeight({ commitment });

  // Fetch the timestamp of the block at the given height
  return await connection.getBlockTime(blockHeight);
}
