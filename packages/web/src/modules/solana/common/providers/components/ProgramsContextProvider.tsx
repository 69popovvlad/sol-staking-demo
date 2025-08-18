"use client";

import {
  FC,
  ReactNode,
  useMemo,
  useEffect,
  useState,
  createContext,
  useContext,
} from "react";
import { PublicKey } from "@solana/web3.js";
import { getMint } from "@solana/spl-token";
import { useConnection } from "@solana/wallet-adapter-react";

interface ProgramsContextType {
  stakingMint: PublicKey;
  stakingDecimals: number;
  rewardsMint: PublicKey;
  rewardsDecimals: number;
  proxyOwner: PublicKey;
  proxySeed: PublicKey;
}

const defaultMintAddress = "So11111111111111111111111111111111111111111";

const ProgramsContext = createContext<ProgramsContextType>({
  stakingMint: new PublicKey(defaultMintAddress),
  stakingDecimals: 0,
  rewardsMint: new PublicKey(defaultMintAddress),
  rewardsDecimals: 0,
  proxyOwner: new PublicKey(defaultMintAddress),
  proxySeed: new PublicKey(defaultMintAddress),
});

export const useProgramsContext = () => useContext(ProgramsContext);

export interface InitialAddresses {
  staking: string;
  rewards: string;
  proxyOwner: string;
  proxySeed: string;
}

interface ProgramsContextProviderProps {
  children: ReactNode;
  initial: InitialAddresses;
}

export const ProgramsContextProvider: FC<ProgramsContextProviderProps> = ({
  children,
  initial,
}) => {
  const [mounted, setMounted] = useState(false);

  const [stakingMintAddress, setStakingMintAddress] =
    useState(defaultMintAddress);
  const [rewardsMintAddress, setRewardsMintAddress] =
    useState(defaultMintAddress);
  const [proxyOwnerAddress, setProxyOwnerAddress] =
    useState(defaultMintAddress);
  const [proxySeedAddress, setProxySeedAddress] = useState(defaultMintAddress);

  const [stakingDecimals, setStakingDecimals] = useState(0);
  const [rewardsDecimals, setRewardsDecimals] = useState(0);

  const { connection } = useConnection();

  useEffect(() => {
    setMounted(true);
    const { staking, rewards, proxyOwner, proxySeed } = initial;
    if (!staking || !rewards || !proxyOwner || !proxySeed) {
      console.error("Missing runtime config");
      return;
    }
    setStakingMintAddress(staking);
    setRewardsMintAddress(rewards);
    setProxyOwnerAddress(proxyOwner);
    setProxySeedAddress(proxySeed);
  }, [initial]);

  useEffect(() => {
    if (!mounted || !connection) return;

    const fetchDecimals = async () => {
      try {
        const stakingMint = await getMint(
          connection,
          new PublicKey(stakingMintAddress)
        );
        const rewardsMint = await getMint(
          connection,
          new PublicKey(rewardsMintAddress)
        );
        
        setStakingDecimals(stakingMint.decimals);
        setRewardsDecimals(rewardsMint.decimals);
      } catch (err) {
        console.error("Failed to load mint decimals:", err);
      }
    };

    fetchDecimals();
  }, [
    mounted,
    connection,
    stakingMintAddress,
    rewardsMintAddress,
  ]);

  const providerValue = useMemo(() => {
    if (!mounted) return null;
    try {
      return {
        stakingMint: new PublicKey(stakingMintAddress),
        stakingDecimals,
        rewardsMint: new PublicKey(rewardsMintAddress),
        rewardsDecimals,
        proxyOwner: new PublicKey(proxyOwnerAddress),
        proxySeed: new PublicKey(proxySeedAddress),
      };
    } catch (e) {
      console.error("Invalid public key during memoization", e);
      return null;
    }
  }, [
    mounted,
    stakingMintAddress,
    rewardsMintAddress,
    proxyOwnerAddress,
    proxySeedAddress,
    stakingDecimals,
    rewardsDecimals,
  ]);

  if (!providerValue) {
    return <div>Loading configuration...</div>;
  }

  return (
    <ProgramsContext.Provider value={providerValue}>
      {children}
    </ProgramsContext.Provider>
  );
};
