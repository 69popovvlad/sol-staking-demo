import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { SolanaAdminContextType } from "@admin/providers/components/SolanaAdminProvider";

export async function checkAndCreateProxy(
  solanaAdmin: SolanaAdminContextType,
  proxyOwner: PublicKey,
  proxySeed: PublicKey
): Promise<TransactionInstruction[]> {
  const [governancePDA] =
    solanaAdmin.proxyPdaApi.findGovernanceStatePDA(proxyOwner);
  const governanseState = await solanaAdmin.provider.connection.getAccountInfo(
    governancePDA,
    {
      commitment: "confirmed",
    }
  );
  console.log(governancePDA.toBase58());

  if (!governanseState) {
    // Get instructions for initialization and PDA creation
    const initIx = await solanaAdmin.proxyApi.initializeInstruction(proxyOwner);
    const createPdaIx = await solanaAdmin.proxyApi.createManagedPdaInstruction(
      proxyOwner,
      proxySeed
    );

    return [initIx, createPdaIx];
  }

  return [];
}
