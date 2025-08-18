import bs58 from "bs58";
import {
  AnchorProvider,
  BorshInstructionCoder,
  Idl,
  Program,
} from "@coral-xyz/anchor";
import { Proxy } from "../../target/types/proxy";
import {
  ProxyIDL,
  Staking as StakingProgram,
  StakingPdaApi,
  StakingIDL,
} from "../index";
import { PublicKey } from "@solana/web3.js";
import { TransactionUtils } from "../utils/TransactionUtils";
import { TransactionProcessor } from "../utils/TransactionProcessor";
import { AdminTransactionResult, DecodedInstruction } from "../utils/types";

export class ProxyStakingPdaApi extends TransactionProcessor<Proxy> {
  private stakingProgram: Program<StakingProgram>;
  private stakingPdaApi: StakingPdaApi;

  constructor(
    provider: AnchorProvider,
    program?: Program<Proxy>,
    stakingProgram?: Program<StakingProgram>
  ) {
    super(provider, ProxyIDL as Idl, program);

    this.stakingProgram =
      stakingProgram ??
      new Program<StakingProgram>(StakingIDL as StakingProgram, provider);
    this.stakingPdaApi = new StakingPdaApi(provider, this.stakingProgram);
  }

  /**
   * Fetches all staking admin transactions since fromTimestamp
   */
  async getStakingAdminTransactions(
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    fromTimestamp: Date,
    maxBlocksToProcess: number = 0
  ): Promise<AdminTransactionResult[]> {
    // Derive the global state PDA for staking
    const [globalStatePDA] = this.stakingPdaApi.findGlobalStatePDA(
      stakingMint,
      rewardsMint
    );

    return TransactionUtils.getSignaturesAndProcess(
      this.provider,
      this.program.programId,
      globalStatePDA,
      stakingMint,
      rewardsMint,
      fromTimestamp,
      (tx, globalPDA, stakingMint, rewardsMint, sigInfo) =>
        this.processStakingAdminTransactions(
          tx,
          globalPDA,
          stakingMint,
          rewardsMint,
          sigInfo
        ),
      maxBlocksToProcess
    );
  }

  /**
   * Process a single transaction to extract staking admin operations
   */
  private processStakingAdminTransactions(
    tx: any,
    globalPDA: PublicKey,
    stakingMint: PublicKey,
    rewardsMint: PublicKey,
    sigInfo?: { signature: string; blockTime: number | null }
  ): AdminTransactionResult[] | null {
    try {
      // Use the shared token pair validator from the base class
      if (!this.validateTokenPair(tx, globalPDA, stakingMint, rewardsMint)) {
        return null;
      }

      // Find and process staking instructions
      const stakingInstructions = this.findProgramInstructions(
        tx.transaction.message.instructions
      );

      if (stakingInstructions.length === 0) return null;

      // Get token transfers
      const transfers = this.getTokenTransfers(tx);

      // Process each instruction
      const results = stakingInstructions.map((rawIx) => {
        try {
          // Special proxy instruction decoding
          const { name, args } = this.decodeStakingInstruction(rawIx);

          const wanted = [
            "updateFee",
            "updateBaseRate",
            "updateBonusRate",
            "updateBonusTimeDiff",
            "updateReferralFeeBps",
            "withdrawAdmin",
          ];
          if (!wanted.includes(name)) return null;

          // Get timestamp
          let timestamp: string;
          if (sigInfo?.blockTime) {
            timestamp = new Date(sigInfo.blockTime * 1000).toISOString();
          } else if (tx.blockTime) {
            timestamp = new Date(tx.blockTime * 1000).toISOString();
          } else {
            timestamp = new Date().toISOString();
          }

          const admin = rawIx.accounts[0].toString();

          // Create result object based on instruction type
          const result: AdminTransactionResult = {
            name,
            user: admin, // For admin operations, user is the admin
            timestamp,
            txHash: sigInfo?.signature || tx.transaction.signatures[0],
            args,
            transfers,
            admin,
          };

          return result;
        } catch (error) {
          console.warn("Error processing staking admin instruction:", error);
          return null;
        }
      });

      return results.filter((x): x is NonNullable<typeof x> => x !== null);
    } catch (error) {
      console.warn("Error in processStakingAdminTransactions:", error);
      return null;
    }
  }

  /**
   * Decodes a staking instruction via Anchor's instruction coder
   * Special handling for proxy instructions that wrap staking instructions
   */
  private decodeStakingInstruction(ix: any): DecodedInstruction {
    const data = typeof ix.data === "string" ? ix.data : bs58.encode(ix.data);
    const coder = new BorshInstructionCoder(this.program.idl as Idl);
    const decoded = coder.decode(data, "base58");

    if (!decoded) {
      throw new Error("Failed to decode proxy instruction");
    }

    if ("instructionData" in decoded.data) {
      const instructionData = decoded.data.instructionData as Buffer;

      const stakingCoder = new BorshInstructionCoder(
        this.stakingProgram.idl as Idl
      );
      const stakingDecoded = stakingCoder.decode(instructionData, "base58");
      if (!stakingDecoded) {
        throw new Error("Failed to decode staking instruction");
      }

      // Find specific Idl instuction
      const ixIdl = (this.stakingProgram.idl as Idl).instructions.find(
        (i) => i.name === stakingDecoded.name
      );

      if (!ixIdl) {
        throw new Error(`Instruction ${stakingDecoded.name} not found in IDL`);
      }

      const args: Record<string, string> = {};
      for (const [i, argDef] of ixIdl.args.entries()) {
        const rawValue = (stakingDecoded.data as Record<string, unknown>)[
          argDef.name
        ];
        // Convert to string all types (BN, boolean, e.t.c)
        args[argDef.name] = rawValue?.toString?.() ?? String(rawValue);
      }

      return { name: stakingDecoded.name, args };
    }

    return { name: decoded.name, args: {} };
  }
}
