import { FC, useEffect, useState, useCallback } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import toast from "react-hot-toast";
import { sendTransaction } from "@/modules/solana/common/wallet/utils";
import { useProgramsContext } from "@/modules/solana/common/providers/components/ProgramsContextProvider";
import { useSolanaAdmin } from "@admin/providers/components/SolanaAdminProvider";

const REFRESH_INTERVAL = 10_000; // 10s

export const ManagerEditor: FC = () => {
  const { connection } = useConnection();
  const wallet = useWallet();
  const programs = useProgramsContext();
  const solanaAdmin = useSolanaAdmin();

  const [currentManager, setCurrentManager] = useState<string | null>(null);
  const [loadingManager, setLoadingManager] = useState(true);
  const [inputValue, setInputValue] = useState<string>("");
  const [pending, setPending] = useState(false);

  // Get the current manager
  const fetchManager = useCallback(async () => {
    setLoadingManager(true);
    try {
      const info = await solanaAdmin.proxyPdaApi.getGovernanceInfo(
        programs.proxyOwner
      );
      setCurrentManager(info.manager ? info.manager.toBase58() : null);
    } catch {
      setCurrentManager(null);
      toast.error("Failed to fetch manager");
    } finally {
      setLoadingManager(false);
    }
  }, [solanaAdmin.proxyPdaApi, programs]);

  useEffect(() => {
    fetchManager();
    const interval = setInterval(fetchManager, REFRESH_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchManager]);

  // Sending a transaction to change the manager
  const handleSubmit = async () => {
    if (!wallet.publicKey) {
      toast.error("Connect your wallet first");
      return;
    }
    let newManagerPubkey: PublicKey | null = null;
    if (inputValue.trim()) {
      try {
        newManagerPubkey = new PublicKey(inputValue.trim());
      } catch {
        toast.error("Invalid address");
        return;
      }
    }
    setPending(true);
    try {
      const instruction = await solanaAdmin.proxyApi.setManagerInstruction(
        wallet.publicKey,
        programs.proxyOwner,
        newManagerPubkey
      );
      const tx = new Transaction().add(instruction);
      const result = await sendTransaction(connection, tx, wallet);
      if (result.value.err) throw new Error(JSON.stringify(result.value.err));
      toast.success(
        newManagerPubkey
          ? "Manager updated successfully!"
          : "Manager removed successfully!"
      );
      setInputValue("");
      fetchManager();
    } catch (e) {
      toast.error(
        "Failed to update manager: " +
          (e instanceof Error ? e.message : String(e))
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="bg-black/[.05] dark:bg-white/[.06] p-5 rounded-lg w-full max-w-xl flex flex-col gap-4">
      <h2 className="text-lg font-bold">Manage Proxy Manager</h2>

      <div className="flex flex-col gap-1">
        <label className="text-sm opacity-70">Current Manager Address</label>
        <div className="flex gap-2 items-center">
          <input
            className="font-mono w-full p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent text-sm"
            readOnly
            value={
              loadingManager
                ? "Loading..."
                : currentManager
                  ? currentManager
                  : "No manager set"
            }
            style={{
              opacity: loadingManager ? 0.7 : 1,
            }}
          />
          {currentManager && (
            <button
              title="Copy"
              className="px-2 py-1 rounded-md bg-black/[.05] dark:bg-white/[.06] hover:bg-black/[.09] dark:hover:bg-white/[.10] font-mono"
              onClick={() => {
                navigator.clipboard.writeText(currentManager);
                toast.success("Copied!");
              }}
            >
              Copy
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm opacity-70">Set New Manager Address</label>
        <input
          className="p-2 px-3 rounded-md border border-black/[.08] dark:border-white/[.145] bg-transparent font-mono"
          placeholder="Enter new manager address or leave blank to remove"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={pending}
        />
        <span className="text-xs text-gray-500">
          To remove manager, leave this field empty and submit.
        </span>
      </div>

      <button
        className={`
          rounded-full border border-solid transition-colors flex items-center justify-center
          ${
            pending ||
            (!wallet.connected
              ? "bg-black/[.05] dark:bg-white/[.06] text-gray-500 cursor-not-allowed border-black/[.08] dark:border-white/[.145]"
              : "bg-foreground text-background border-transparent hover:bg-[#383838] dark:hover:bg-[#ccc]")
          }
          h-10 px-4
        `}
        disabled={pending || !wallet.connected}
        onClick={handleSubmit}
      >
        {pending
          ? "Processing..."
          : wallet.connected
            ? "Update Manager"
            : "Connect Wallet"}
      </button>
    </div>
  );
};

export default ManagerEditor;
