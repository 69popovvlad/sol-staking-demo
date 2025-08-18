import { useAnchorProvider } from "@/modules/solana/common/providers/hooks/useAnchorProvider";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  Staking,
  Proxy,
  StakingIDL,
  ProxyIDL,
  StakingAdminApi,
  StakingPdaApi,
  ProxyPdaApi,
  ProxyStakingApi,
  ProxyApi,
  ProxyMintApi,
} from "@staking/sol-chain";
import {
  createContext,
  FC,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

export interface SolanaAdminContextType {
  provider: AnchorProvider;

  proxyProgram: Program<Proxy>;
  stakingProgram: Program<Staking>;

  proxyPdaApi: ProxyPdaApi;
  proxyApi: ProxyApi;
  proxyStakingApi: ProxyStakingApi;
  proxyMintApi: ProxyMintApi;
  stakingPdaApi: StakingPdaApi;
  stakingAdminApi: StakingAdminApi;
}

// Create empty implementations that will be replaced when real data is available
class EmptyContext implements SolanaAdminContextType {
  // This will be a real AnchorProvider when initialized
  provider = {} as AnchorProvider;

  // Empty program stubs
  proxyProgram = {} as Program<Proxy>;
  stakingProgram = {} as Program<Staking>;

  // Empty API stubs
  proxyPdaApi = {} as ProxyPdaApi;
  proxyApi = {} as ProxyApi;
  proxyStakingApi = {} as ProxyStakingApi;
  proxyMintApi = {} as ProxyMintApi;
  stakingPdaApi = {} as StakingPdaApi;
  stakingAdminApi = {} as StakingAdminApi;
}

const SolanaAdminContext = createContext<SolanaAdminContextType>(
  new EmptyContext()
);

export const useSolanaAdmin = () => useContext(SolanaAdminContext);

interface SolanaAdminProviderProps {
  children: ReactNode;
}

export const SolanaAdminProvider: FC<SolanaAdminProviderProps> = ({
  children,
}) => {
  const anchorProvider = useAnchorProvider();
  const [contextValue, setContextValue] =
    useState<SolanaAdminContextType | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (!anchorProvider) return;

    try {
      // Create programs first
      const proxyProgram = new Program<Proxy>(
        ProxyIDL as Proxy,
        anchorProvider
      );
      const stakingProgram = new Program<Staking>(
        StakingIDL as Staking,
        anchorProvider
      );

      // Create APIs using the programs
      const proxyPdaApi = new ProxyPdaApi(anchorProvider, proxyProgram);
      const proxyApi = new ProxyApi(anchorProvider, proxyProgram);
      const proxyStakingApi = new ProxyStakingApi(anchorProvider, proxyProgram);

      const stakingPdaApi = new StakingPdaApi(anchorProvider, stakingProgram);
      const stakingAdminApi = new StakingAdminApi(
        anchorProvider,
        stakingProgram
      );

      const proxyMintApi = new ProxyMintApi(anchorProvider, proxyProgram);

      // Create the context value object all at once
      setContextValue({
        provider: anchorProvider,
        proxyProgram,
        proxyPdaApi,
        proxyApi,
        proxyStakingApi,
        proxyMintApi,
        stakingProgram,
        stakingPdaApi,
        stakingAdminApi,
      });

      setIsInitialized(true);
    } catch (error) {
      console.error("Failed to initialize Solana Admin context:", error);
    }
  }, [anchorProvider]);

  if (!isInitialized || !contextValue) {
    // Show nothing or a loading spinner until initialized
    return <div>Connecting</div>;
  }

  return (
    <SolanaAdminContext.Provider value={contextValue}>
      {children}
    </SolanaAdminContext.Provider>
  );
};
