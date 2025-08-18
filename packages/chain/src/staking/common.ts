import { PublicKey, AccountMeta } from "@solana/web3.js";
import { StakingPdaApi } from "./StakingPdaApi";

export async function getLastChunksMetas(
  pdaApi: StakingPdaApi,
  stakingMint: PublicKey,
  rewardsMint: PublicKey,
  limit = 10
): Promise<AccountMeta[]> {
  const globalState = await pdaApi.getGlobalStakingInfo(
    stakingMint,
    rewardsMint
  );

  const chunks: {
    pubkey: PublicKey;
    isWritable: boolean;
    isSigner: boolean;
  }[] = [];
  for (
    let chunkId = globalState.currentChunkId;
    chunkId >= 0 && chunkId > globalState.currentChunkId - limit;
    --chunkId
  ) {
    chunks.push({
      pubkey: pdaApi.findCheckpointsPDA(stakingMint, rewardsMint, chunkId)[0],
      isWritable: false,
      isSigner: false,
    });
  }

  return chunks;
}
