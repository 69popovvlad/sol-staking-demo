import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@coral-xyz/anchor";
import { useMemo } from "react";
import { ConfirmOptions } from "@solana/web3.js";

const defaultOptions = AnchorProvider.defaultOptions();

export function useAnchorProvider(opts?: ConfirmOptions) {
  const { connection } = useConnection();
  const walletContext = useWallet();

  return useMemo(() => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !walletContext.signTransaction ||
      !walletContext.signAllTransactions
    ) {
      return null;
    }

    // Use explicit casts to bypass type checking
    // @ts-expect-error TS-2345 - Ignore type issues since we've already checked for the presence of the required fields
    return new AnchorProvider(connection, walletContext, opts ?? defaultOptions);
  }, [connection, walletContext, opts]);
}
