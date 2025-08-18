import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useReferralKey } from "./useReferralKey";

const STORAGE_KEY = "referral_code";

export function usePersistReferralCode() {
  const { publicKey } = useWallet();
  const { key, loading: keyLoading } = useReferralKey();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (keyLoading) {
      return;
    }

    const ref = searchParams.get("ref") || localStorage.getItem(STORAGE_KEY);
    if (!ref || typeof window === "undefined" || !key) return;

    if (key === ref) {
      console.warn("Referrer is the same as wallet. Ignoring.");
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    localStorage.setItem(STORAGE_KEY, ref);
  }, [searchParams, publicKey, key, keyLoading]);
}
