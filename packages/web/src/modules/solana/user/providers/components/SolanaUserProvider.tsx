import { useAnchorProvider } from "@/modules/solana/common/providers/hooks/useAnchorProvider";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  Staking,
  StakingIDL,
  StakingUserApi,
  StakingPdaApi,
} from "@staking/sol-chain";
import {
  createContext,
  FC,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

interface SolanaUserContextType {
  provider: AnchorProvider;

  stakingProgram: Program<Staking>;
  stakingPdaApi: StakingPdaApi;
  stakingUserApi: StakingUserApi;
}

// Create empty implementations that will be replaced when real data is available
class EmptyContext implements SolanaUserContextType {
  // This will be a real AnchorProvider when initialized
  provider = {} as AnchorProvider;

  // Empty program stubs
  stakingProgram = {} as Program<Staking>;

  // Empty API stubs
  stakingPdaApi = {} as StakingPdaApi;
  stakingUserApi = {} as StakingUserApi;
}

const SolanaUserContext = createContext<SolanaUserContextType>(
  new EmptyContext()
);

export const useSolanaUser = () => useContext(SolanaUserContext);

interface SloanaUserProviderProps {
  children: ReactNode;
  loadingComponent?: ReactNode;
}

export const SolanaUserProvider: FC<SloanaUserProviderProps> = ({
  children,
  loadingComponent = <div>Connecting</div>,
}) => {
  const anchorProvider = useAnchorProvider();
  const [contextValue, setContextValue] = useState<SolanaUserContextType>(
    new EmptyContext()
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!anchorProvider) {
      return;
    }

    const initializeContext = async () => {
      try {
        // Create programs first
        const stakingProgram = new Program<Staking>(
          StakingIDL as Staking,
          anchorProvider
        );

        // Create APIs using the programs
        const stakingPdaApi = new StakingPdaApi(anchorProvider, stakingProgram);
        const stakingUserApi = new StakingUserApi(
          anchorProvider,
          stakingProgram
        );

        // Create the context value object all at once
        setContextValue({
          provider: anchorProvider,
          stakingProgram,
          stakingPdaApi,
          stakingUserApi,
        });

        setIsLoading(false);
      } catch (error) {
        console.error("Failed to initialize Solana User context:", error);
      }
    };

    initializeContext();
  }, [anchorProvider]);

  if (isLoading) {
    return <>{loadingComponent}</>;
  }

  return (
    <SolanaUserContext.Provider value={contextValue}>
      {children}
    </SolanaUserContext.Provider>
  );
};
