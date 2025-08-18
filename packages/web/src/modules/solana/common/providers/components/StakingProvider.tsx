import { useConnection } from "@solana/wallet-adapter-react";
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
  useMemo,
} from "react";
import { PublicKey } from "@solana/web3.js";

interface StakingContextType {
  stakingProgram: Program<Staking>;
  stakingPdaApi: StakingPdaApi;
  stakingUserApi: StakingUserApi;
}

// Create empty implementations that will be replaced when real data is available
class EmptyContext implements StakingContextType {
  stakingProgram = {} as Program<Staking>;
  stakingPdaApi = {} as StakingPdaApi;
  stakingUserApi = {} as StakingUserApi;
}

const StakingContext = createContext<StakingContextType>(new EmptyContext());

export const useStaking = () => useContext(StakingContext);

interface StakingProviderProps {
  children: ReactNode;
  loadingComponent?: ReactNode;
}

export const StakingProvider: FC<StakingProviderProps> = ({
  children,
  loadingComponent = <div>Loading staking data...</div>,
}) => {
  const { connection } = useConnection();
  const [contextValue, setContextValue] = useState<StakingContextType>(
    new EmptyContext()
  );
  const [isLoading, setIsLoading] = useState(true);

  // Create a read-only provider that doesn't require a wallet
  const readOnlyProvider = useMemo(() => {
    return new AnchorProvider(
      connection,
      {
        publicKey: PublicKey.default,
        signTransaction: async () => {
          throw new Error("Read-only provider cannot sign transactions");
        },
        signAllTransactions: async () => {
          throw new Error("Read-only provider cannot sign transactions");
        },
      },
      AnchorProvider.defaultOptions()
    );
  }, [connection]);

  useEffect(() => {
    const initializeContext = async () => {
      try {
        console.log("Initializing Staking context...");

        // Create staking program with read-only provider
        const stakingProgram = new Program<Staking>(
          StakingIDL as Staking,
          readOnlyProvider
        );

        // Create staking APIs
        const stakingPdaApi = new StakingPdaApi(readOnlyProvider, stakingProgram);
        const stakingUserApi = new StakingUserApi(
          readOnlyProvider,
          stakingProgram
        );

        // Create the context value
        setContextValue({
          stakingProgram,
          stakingPdaApi,
          stakingUserApi,
        });

        setIsLoading(false);
        console.log("Staking context initialized successfully");
      } catch (error) {
        console.error("Failed to initialize Staking context:", error);
        setIsLoading(false);
      }
    };

    initializeContext();
  }, [readOnlyProvider]);

  if (isLoading) {
    return <>{loadingComponent}</>;
  }

  return (
    <StakingContext.Provider value={contextValue}>
      {children}
    </StakingContext.Provider>
  );
}; 