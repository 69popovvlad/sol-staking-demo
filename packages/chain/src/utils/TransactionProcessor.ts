import {
  ParsedTransactionWithMeta,
  PublicKey,
  ParsedInstruction,
  PartiallyDecodedInstruction,
} from "@solana/web3.js";
import {
  BorshInstructionCoder,
  Program,
  Idl,
  BN,
  AnchorProvider,
} from "@coral-xyz/anchor";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { DecodedInstruction, TokenTransfer } from "./types";
import bs58 from "bs58";

export class TransactionProcessor<T extends Idl> {
  protected program: Program<T>;

  constructor(
    protected provider: AnchorProvider,
    idl: Idl,
    program?: Program<T>
  ) {
    this.program = program ?? new Program<T>(idl as T, provider);
  }

  /**
   * Find instructions for specific program in transaction
   */
  protected findProgramInstructions(
    instructions: (PartiallyDecodedInstruction | ParsedInstruction)[]
  ): PartiallyDecodedInstruction[] {
    return instructions.filter(
      (ix): ix is PartiallyDecodedInstruction =>
        "programId" in ix &&
        ix.programId.equals(this.program.programId) &&
        (typeof (ix as PartiallyDecodedInstruction).data === "string" ||
          Buffer.isBuffer((ix as PartiallyDecodedInstruction).data))
    );
  }

  /**
   * Decode instruction using program's IDL
   */
  protected decodeInstruction(
    ix: PartiallyDecodedInstruction
  ): DecodedInstruction {
    const data = typeof ix.data === "string" ? ix.data : bs58.encode(ix.data);
    const coder = new BorshInstructionCoder(this.program.idl as Idl);
    const decoded = coder.decode(data, "base58");

    if (!decoded) {
      throw new Error("Failed to decode instruction");
    }

    // Find specific Idl instuction
    const ixIdl = (this.program.idl as Idl).instructions.find(
      (i) => i.name === decoded.name
    );

    if (!ixIdl) {
      throw new Error(`Instruction ${decoded.name} not found in IDL`);
    }

    const args: Record<string, string> = {};
    for (const [i, argDef] of ixIdl.args.entries()) {
      const rawValue = (decoded.data as Record<string, unknown>)[argDef.name];
      // Convert to string all types (BN, boolean, e.t.c)
      args[argDef.name] = rawValue?.toString?.() ?? String(rawValue);
    }

    return { name: decoded.name, args };
  }

  /**
   * Extract token transfers from transaction
   */
  protected getTokenTransfers(tx: ParsedTransactionWithMeta): TokenTransfer[] {
    const transfers: TokenTransfer[] = [];

    if (
      !tx.meta?.postTokenBalances ||
      !tx.meta?.preTokenBalances ||
      !tx.meta.innerInstructions
    )
      return transfers;

    const tokenInstructions = tx.meta.innerInstructions.flatMap((ix: any) =>
      ix.instructions.filter(
        (i: any) =>
          i.program === "spl-token" &&
          i.programId.equals(TOKEN_PROGRAM_ID) &&
          (i.parsed?.type === "transfer" ||
            i.parsed?.type === "transferChecked")
      )
    );

    tokenInstructions.forEach((ix: any) => {
      transfers.push({
        from: ix.parsed.info.source,
        to: ix.parsed.info.destination,
        amount: ix.parsed.info.tokenAmount.amount,
        mint: ix.parsed.info.mint,
      });
    });

    return transfers;
  }

  /**
   * Validate transaction involves correct token pair
   */
  protected validateTokenPair(
    tx: any,
    globalPDA: PublicKey,
    tokenA: PublicKey,
    tokenB: PublicKey
  ): boolean {
    const touchedGlobalState = tx.transaction.message.accountKeys.some(
      (k: { pubkey: PublicKey }) => k.pubkey.equals(globalPDA)
    );

    if (touchedGlobalState) return true;

    const allKeys = tx.transaction.message.accountKeys.map((k: any) =>
      k.pubkey ? k.pubkey : k
    );

    const hasTokenA = allKeys.some((k: any) => k.equals(tokenA));
    const hasTokenB = allKeys.some((k: any) => k.equals(tokenB));

    if (!hasTokenA || !hasTokenB) return false;

    // Check token order in instructions
    for (const ix of tx.transaction.message.instructions) {
      if (!ix.programId || !ix.programId.equals(this.program.programId))
        continue;

      const ixAccounts = ix.accounts?.map((idx: number) => allKeys[idx]) || [];

      for (let i = 0; i < ixAccounts.length - 1; i++) {
        if (
          ixAccounts[i]?.equals(tokenA) &&
          ixAccounts[i + 1]?.equals(tokenB)
        ) {
          return true;
        }
      }
    }

    return false;
  }
}
