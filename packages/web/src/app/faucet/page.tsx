"use client";

import { useEffect, useState, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";

import AirdropRequest from "@/modules/solana/admin/airdrop/components/AirdropRequest";
import StakingFaucet from "@/modules/solana/user/staking/components/StakingFaucet";

export default function FaucetPage() {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [sol, setSol] = useState<string>("0.0000");
  const [loading, setLoading] = useState(false);

  const fetchSol = useCallback(async () => {
    if (!connected || !publicKey) {
      setSol("0.0000");
      return;
    }
    try {
      setLoading(true);
      const lamports = await connection.getBalance(publicKey, "confirmed");
      setSol((lamports / LAMPORTS_PER_SOL).toFixed(4));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [connected, publicKey, connection]);

  useEffect(() => {
    fetchSol();
    const id = setInterval(fetchSol, 15_000);
    return () => clearInterval(id);
  }, [fetchSol]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Header */}
          <div className="text-center">
            <h1 className="text-4xl font-bold mb-2">Faucet & Airdrop</h1>
            <p className="text-gray-600 dark:text-gray-400">
              Get SOL for fees and test tokens for staking
            </p>
          </div>

          {/* Airdrop block */}
          <AirdropRequest />

          {/* Staking faucet block */}
          <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 space-y-4">
            <h2 className="text-xl font-semibold">Staking Faucet</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Receive tokens for staking to test how it works (no more than 200
              at a time).
            </p>

            <StakingFaucet />
          </section>
        </div>
      </div>
    </div>
  );
}
