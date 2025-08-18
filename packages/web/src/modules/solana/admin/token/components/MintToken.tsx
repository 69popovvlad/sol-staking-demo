import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { FC, useState } from "react";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  MINT_SIZE,
  getMinimumBalanceForRentExemptMint,
} from "@solana/spl-token";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { useSolanaAdmin } from "../../providers/components/SolanaAdminProvider";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { checkAndCreateProxy } from "../../proxy/utils";

const MintToken: FC = () => {
  const [isMinting, setIsMinting] = useState(false);
  const [mintAddress, setMintAddress] = useState<string>("");
  const [mintDecimals, setMintDecimals] = useState<number>(6);
  const [txError, setTxError] = useState<string | null>(null);

  const walletContext = useWallet();
  const { connection } = useConnection();
  const solanaAdmin = useSolanaAdmin();
  const { proxyOwner, proxySeed } = useProgramsContext();

  const handleMint = async () => {
    if (
      !walletContext.connected ||
      !walletContext.publicKey ||
      !walletContext.signTransaction
    )
      return;

    setIsMinting(true);
    setTxError(null);

    try {
      // Preparing transaction
      const transaction = new Transaction();

      const proxyInstructions = await checkAndCreateProxy(solanaAdmin, proxyOwner, proxySeed);
      if (proxyInstructions.length > 0) {
        transaction.add(...proxyInstructions);
      }

      // Create a new keypair for the mint
      const mintKeypair = Keypair.generate();

      // Get minimum balance for rent exemption for the mint
      const lamports = await getMinimumBalanceForRentExemptMint(connection);

      // 1. Create the mint account
      const createMintAccountIx = SystemProgram.createAccount({
        fromPubkey: walletContext.publicKey,
        newAccountPubkey: mintKeypair.publicKey,
        space: MINT_SIZE,
        lamports,
        programId: TOKEN_PROGRAM_ID,
      });

      console.log(proxyOwner.toBase58())
      console.log(proxySeed.toBase58())

      // 2. Proxy initialize mint instruction
      const proxyInitMintIx =
        await solanaAdmin.proxyMintApi.createMintInstruction(
          walletContext.publicKey,
          proxyOwner,
          mintDecimals,
          mintKeypair
        );

      // 3. Build transaction with both instructions
      transaction.add(createMintAccountIx, proxyInitMintIx);

      // 4. Sign and send (wallet + mintKeypair)
      const result = await sendTransaction(
        connection,
        transaction,
        walletContext,
        mintKeypair
      );

      if (result.value.err) {
        setTxError(`Mint creation error: ${JSON.stringify(result.value.err)}`);
        setIsMinting(false);
        return;
      }

      setMintAddress(mintKeypair.publicKey.toBase58());
    } catch (error) {
      setTxError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsMinting(false);
    }
  };

  const canMintToken =
    !isMinting &&
    walletContext.connected &&
    walletContext.publicKey &&
    mintDecimals > 0;

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl">
      <h2 className="text-lg font-bold mb-4">Mint New Token</h2>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3">
          <label htmlFor="mint-decimals" className="text-sm opacity-70">
            Mint Token Decimals
          </label>
          <input
            id="mint-decimals"
            type="number"
            placeholder="6"
            value={mintDecimals}
            onChange={(e) => setMintDecimals(e.target.valueAsNumber)}
            min="1"
            step="1"
            className="w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent"
          />
        </div>

        <button
          onClick={handleMint}
          disabled={!canMintToken}
          className={`
            rounded-full border border-solid transition-colors flex items-center justify-center
            ${
              canMintToken
                ? "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]"
                : "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
            }
            h-10 px-4 mt-2
          `}
        >
          {isMinting ? "Minting..." : "Mint Token"}
        </button>
        {mintAddress && (
          <div className="text-xs text-right opacity-70 break-all">
            Mint Address: {mintAddress}
          </div>
        )}
        {txError && (
          <div className="text-xs text-red-500 break-all mt-2">
            Error: {txError}
          </div>
        )}
      </div>
    </div>
  );
};

export default MintToken;
