import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";

type RefKeyState = { key?: string; loading: boolean; error?: string };

export function useReferralKey(): RefKeyState {
  const { connected, publicKey } = useWallet();
  const [state, setState] = useState<RefKeyState>({ loading: true });

  useEffect(() => {
    const wallet = publicKey?.toBase58();
    if (!connected || !wallet) {
      setState({ loading: true });
      return;
    }

    let abort = false;
    setState({ loading: true });

    fetch(`/api/referral?wallet=${wallet}`)
      .then((r) => r.json())
      .then((data) => {
        if (abort) return;

        if (data.referralKey) {
          setState({ key: data.referralKey, loading: false });
        } else {
          setState({ error: "No code in response", loading: false });
        }
      })
      .catch((e) => {
        if (!abort) {
          setState({ error: e.message, loading: false });
        }
      });

    return () => {
      abort = true;
    };
  }, [connected, publicKey]);

  return state;
}
