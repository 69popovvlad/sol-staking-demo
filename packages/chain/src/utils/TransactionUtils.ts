import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  Connection,
  PublicKey,
  Message,
  ParsedMessage,
  VersionedMessage,
  ParsedTransactionWithMeta,
  ParsedBlockResponse,
} from "@solana/web3.js";

/**
 * Shared transaction handling utilities for PDA APIs
 * Improves transaction search and processing, especially on local Solana networks
 *
 * IMPORTANT HISTORICAL DATA CONSIDERATIONS:
 *
 * 1. Block Retention:
 *    - Standard RPC nodes only store ~2-3 days of block history
 *    - For older data, you must use an archival RPC provider (Helius, QuickNode Archive tier, etc.)
 *    - Self-hosted validators need `--limit-ledger-size 0` for unlimited history
 *
 * 2. API Limitations:
 *    - getBlocks(): limited to 500,000 slots per call (~1.4 days on mainnet)
 *    - getSignaturesForAddress(): limited to 1000 signatures or 30 days, whichever comes first
 *
 * 3. Test Cases:
 *    - Recent slots (<2 days): Works on any RPC
 *    - 2-30 days: Requires archive node
 *    - >30 days: Requires BigTable or third-party indexers
 */
export class TransactionUtils {
  /**
   * Default commitment level to use for all RPC calls
   * "confirmed" is recommended for local development to see recent transactions
   * On mainnet, "finalized" may be preferred for production use
   */
  static DEFAULT_COMMITMENT = "confirmed";

  /**
   * Prevents overlapping scan operations by program/PDA pair
   * Used to avoid multiple parallel scans of the same data
   */
  private static activeScanLocks: Map<string, boolean> = new Map();

  /**
   * Generate lock key for synchronization
   */
  private static getScanLockKey(programId: PublicKey, pda: PublicKey): string {
    return `${programId.toString()}-${pda.toString()}`;
  }

  /**
   * Acquire a scan lock to prevent overlapping operations
   * Returns true if lock was acquired, false if another scan is already in progress
   */
  private static acquireScanLock(
    programId: PublicKey,
    pda: PublicKey
  ): boolean {
    const key = this.getScanLockKey(programId, pda);
    if (this.activeScanLocks.get(key) === true) {
      console.log(
        `LOCK REJECTED: Scan already in progress for ${programId.toString()} + ${pda.toString()}`
      );
      return false;
    }
    console.log(
      `LOCK ACQUIRED: Starting scan for ${programId.toString()} + ${pda.toString()}`
    );
    this.activeScanLocks.set(key, true);
    return true;
  }

  /**
   * Release a scan lock when operation is complete
   */
  private static releaseScanLock(programId: PublicKey, pda: PublicKey): void {
    const key = this.getScanLockKey(programId, pda);
    console.log(
      `LOCK RELEASED: Completed scan for ${programId.toString()} + ${pda.toString()}`
    );
    this.activeScanLocks.set(key, false);
  }

  /**
   * Detects if the connected RPC endpoint is archival by probing the first available block.
   * This is critical for historical sync >2-3 days old.
   *
   * @param connection Solana connection
   * @returns Promise resolving to true if the node appears to be archival
   */
  static async isArchivalNode(connection: Connection): Promise<boolean> {
    try {
      // Get the oldest available block
      const oldestSlot = await connection.getFirstAvailableBlock();

      // Try to fetch the block - if it works, the node likely has archival capabilities
      await connection.getBlock(oldestSlot, {
        commitment: this.DEFAULT_COMMITMENT as any,
        maxSupportedTransactionVersion: 0,
      });

      // Also check the distance between oldest and newest to ensure sufficient history
      const latestSlot = await connection.getSlot(
        this.DEFAULT_COMMITMENT as any
      );
      const historySpan = latestSlot - oldestSlot;

      // If we have more than 3 days of history (assuming 400ms/slot), likely archival
      // 3 days ≈ 648,000 slots
      const isLikelyArchival = historySpan > 648000;

      console.log(
        `RPC node history: ${Math.round(historySpan / 2400) / 10} days (${isLikelyArchival ? "archival" : "standard"})`
      );
      return isLikelyArchival;
    } catch (error) {
      console.warn("Failed to detect RPC archival status:", error);
      return false;
    }
  }

  /**
   * Fetches transaction signatures in a more resilient way with proper token filtering
   * Works with both local and mainnet Solana networks
   *
   * IMPORTANT: getSignaturesForAddress() is limited to ~1000 signatures or 30 days,
   * whichever comes first. For high-traffic programs or longer history, use block scanning.
   */
  static async getTransactionSignatures(
    connection: Connection,
    programId: PublicKey,
    pda: PublicKey,
    fromTimestamp: Date,
    maxIterations: number = 5
  ): Promise<{ signature: string; blockTime: number | null }[]> {
    const sigInfos: { signature: string; blockTime: number | null }[] = [];

    // Strategy 1: First try with the PDA (most specific approach)
    try {
      const pdaBatch = await connection.getSignaturesForAddress(pda, {
        limit: 100,
        // TypeScript typing issue: commitment is supported by the API
        // @ts-ignore
        commitment: this.DEFAULT_COMMITMENT,
      });

      for (const info of pdaBatch) {
        if (info.blockTime && info.blockTime * 1000 < fromTimestamp.getTime()) {
          continue;
        }

        sigInfos.push({
          signature: info.signature,
          blockTime: info.blockTime ?? null,
        });
      }

      if (sigInfos.length > 0) {
        // If we found signatures with the PDA, return early (this is the most accurate approach)
        console.log(
          `Found ${sigInfos.length} signatures using the specific PDA search`
        );
        return sigInfos;
      }
    } catch (pdaError) {
      console.warn(
        "Error getting signatures for specific PDA, falling back to program search:",
        pdaError
      );
    }

    // Strategy 2: If PDA lookup returns no results, try with program ID
    try {
      let before: string | undefined;

      for (let i = 0; i < maxIterations; i++) {
        const batch = await connection.getSignaturesForAddress(programId, {
          before,
          limit: 100,
          // TypeScript typing issue: commitment is supported by the API
          // @ts-ignore
          commitment: this.DEFAULT_COMMITMENT,
        });

        if (batch.length === 0) break;

        for (const info of batch) {
          // Only filter by time if blockTime is available
          if (
            info.blockTime &&
            info.blockTime * 1000 < fromTimestamp.getTime()
          ) {
            continue;
          }

          sigInfos.push({
            signature: info.signature,
            blockTime: info.blockTime ?? null,
          });
        }

        before = batch[batch.length - 1].signature;
        if (batch.length < 100) break;
      }

      if (sigInfos.length > 0) {
        console.log(
          `Found ${sigInfos.length} signatures using program ID search`
        );
      }
    } catch (error) {
      console.warn("Error getting signatures for program:", error);
    }

    return sigInfos;
  }

  /**
   * Scans blocks for program transactions in a robust and efficient manner.
   *
   * NOTE: On mainnet, standard RPC nodes only store block history for ~2-3 days (unless you use an archive RPC).
   * To fetch older transactions, you must use an archive RPC provider or a self-hosted validator with unlimited ledger.
   *
   * Batch size limit: getBlocks() supports a maximum window of 500,000 slots (~1.4 days on mainnet at 400ms/slot).
   * For multi-day history, the method automatically chunks requests into compliant windows.
   *
   * @param connection Solana connection
   * @param programId Program ID to filter transactions
   * @param pda PDA to filter transactions (optional)
   * @param processTxFn Function to process matching transactions
   * @param validationFn Optional additional validation function to filter transactions
   * @param lookbackSlots Number of slots to look back from the latest slot (default: 50,000 ~ approximately 5.5 hours)
   * @param batchSize Maximum number of slots to request in a single getBlocks call (max 500,000 by RPC limit)
   * @param maxBlocksToProcess Maximum number of blocks to process (0 for unlimited)
   */
  static async searchBlocksForProgramTxs<T>(
    connection: Connection,
    programId: PublicKey,
    pda: PublicKey,
    processTxFn: (tx: ParsedTransactionWithMeta) => T[] | null,
    validationFn?: (tx: ParsedTransactionWithMeta) => boolean,
    lookbackSlots: number = 50_000,
    batchSize: number = 100_000,
    maxBlocksToProcess: number = 0
  ): Promise<T[]> {
    try {
      // Prevent overlapping scans for the same program/PDA pair
      if (!this.acquireScanLock(programId, pda)) {
        console.log(
          `Scan already in progress for ${programId.toString()} + ${pda.toString()}, skipping duplicate scan`
        );
        return [];
      }

      console.log(
        `Searching blocks over ${lookbackSlots} slots for program transactions`
      );

      // Check if RPC is likely archival if requesting significant history
      if (lookbackSlots > 500_000) {
        const isArchival = await this.isArchivalNode(connection);
        if (!isArchival) {
          console.warn(`
[!] WARNING: Your RPC endpoint may not be archival. History older than 2-3 days might be missing.
    For complete historical synchronization, use an archive node (e.g., Helius, QuickNode Archive tier,
    or your own validator with --limit-ledger-size 0).
          `);
        }
      }

      // Get the latest confirmed slot
      const latestSlot = await connection.getSlot(
        this.DEFAULT_COMMITMENT as any
      );
      const fromSlot = Math.max(0, latestSlot - lookbackSlots);

      const results: T[] = [];
      let end = latestSlot;
      let totalBlocksProcessed = 0;

      // Process blocks in batches respecting RPC limit (max 500k slots per call)
      // On mainnet, 500,000 slots ≈ 1.4 days (at 400ms/slot)
      while (
        end > fromSlot &&
        (maxBlocksToProcess === 0 || totalBlocksProcessed < maxBlocksToProcess)
      ) {
        const start = Math.max(fromSlot, end - batchSize + 1);

        // 1. Get only existing block slots (avoiding "Block not available" errors)
        console.log(
          `Fetching blocks from slot ${start} to ${end} (window size: ${end - start + 1} slots)`
        );
        let blockSlots: number[] = [];

        try {
          // Fetch existing blocks only within [start, end] window (max 500k slots per Solana RPC API)
          blockSlots = await connection.getBlocks(
            start,
            end,
            this.DEFAULT_COMMITMENT as any
          );
          console.log(`Found ${blockSlots.length} existing blocks in range`);

          // If no blocks found in this range, move to the next batch and log a warning
          if (blockSlots.length === 0) {
            console.warn(
              `No blocks found in slots ${start}-${end}: likely pruned by RPC. Use archive node for historical sync.`
            );
            end = start - 1;
            continue;
          }
        } catch (error) {
          console.warn(
            `Error fetching blocks from slot ${start} to ${end}:`,
            error
          );
          // If we fail to get blocks for this range, try a smaller range
          end = Math.floor((end + start) / 2);
          continue;
        }

        // Limit blocks to process if maxBlocksToProcess is specified
        if (
          maxBlocksToProcess > 0 &&
          totalBlocksProcessed + blockSlots.length > maxBlocksToProcess
        ) {
          const remaining = maxBlocksToProcess - totalBlocksProcessed;
          blockSlots = blockSlots.slice(0, remaining);
          console.log(
            `Limiting to ${remaining} blocks due to maxBlocksToProcess constraint`
          );
        }

        // 2. Process each block with parallel batches for better performance
        const blockBatchSize = 25; // Process 25 blocks at a time
        for (let i = 0; i < blockSlots.length; i += blockBatchSize) {
          const batchSlots = blockSlots.slice(i, i + blockBatchSize);

          // Process batch of blocks in parallel
          const blockPromises = batchSlots.map(async (slot) => {
            try {
              // Get the block with transactions
              const block = await connection.getBlock(slot, {
                commitment: this.DEFAULT_COMMITMENT as any,
                maxSupportedTransactionVersion: 0,
              });

              if (
                !block ||
                !block.transactions ||
                block.transactions.length === 0
              ) {
                return [];
              }

              // Process transactions in the block
              const blockTxPromises = block.transactions
                .filter((tx) => tx.meta && !tx.meta.err) // Skip failed transactions
                .map(async (tx) => {
                  try {
                    // Check if transaction involves our specific PDA
                    // Get account keys appropriately for both legacy and versioned messages
                    const message = tx.transaction.message;
                    const accountKeys =
                      "accountKeys" in message
                        ? message.accountKeys
                        : (message as any).staticAccountKeys || [];

                    const involvesTargetPda = accountKeys.some((key: any) =>
                      key instanceof PublicKey
                        ? key.equals(pda)
                        : key.pubkey && key.pubkey.equals(pda)
                    );

                    // If it doesn't involve our target PDA, check if it at least involves our program
                    if (!involvesTargetPda) {
                      // Handle both legacy and versioned transactions
                      const message = tx.transaction.message;
                      const instructions =
                        "instructions" in message
                          ? message.instructions
                          : (message as any).compiledInstructions;

                      const programIx = instructions.find(
                        (ix: any) =>
                          "programId" in ix && ix.programId.equals(programId)
                      );

                      // If neither condition is met, skip this transaction
                      if (!programIx) return null;
                    }

                    // Get the full transaction to decode instructions
                    const fullTx = await connection.getParsedTransaction(
                      tx.transaction.signatures[0],
                      {
                        commitment: this.DEFAULT_COMMITMENT as any,
                        maxSupportedTransactionVersion: 0,
                      }
                    );

                    if (!fullTx) return null;

                    // Apply additional custom validation if provided
                    if (validationFn && !validationFn(fullTx)) {
                      console.debug(
                        `Transaction ${tx.transaction.signatures[0]} failed custom validation`
                      );
                      return null;
                    }

                    // Process the transaction
                    const processed = processTxFn(fullTx);
                    if (processed && processed.length > 0) {
                      console.log(
                        `Found matching transaction: ${tx.transaction.signatures[0]}`
                      );
                    }
                    return processed;
                  } catch (txError) {
                    console.warn(
                      `Error processing transaction in block ${slot}:`,
                      txError
                    );
                    return null;
                  }
                });

              const blockResults = await Promise.all(blockTxPromises);
              return blockResults
                .filter((x): x is NonNullable<typeof x> => x !== null)
                .flat();
            } catch (blockError: any) {
              // If the block is not available (e.g., pruned from RPC), skip and continue.
              // This happens if using a non-archive node for old slots.
              if (blockError?.message?.includes("Block not available")) {
                // This is not an error, just a common occurrence with non-archive nodes
                console.debug(`Block ${slot} not available, skipping`);
              } else {
                console.warn(
                  `Error processing block ${slot}, skipping:`,
                  blockError?.message || blockError
                );
              }
              return [];
            }
          });

          // Wait for all blocks in this batch to be processed
          const batchResults = await Promise.all(blockPromises);
          const newResults = batchResults.flat();
          results.push(...newResults);

          // Update total blocks processed
          totalBlocksProcessed += batchSlots.length;

          // Log progress periodically
          if (
            i % (blockBatchSize * 4) === 0 ||
            i + blockBatchSize >= blockSlots.length
          ) {
            console.log(
              `Processed ${Math.min(i + blockBatchSize, blockSlots.length)}/${blockSlots.length} blocks. Found ${results.length} results so far.`
            );
          }

          // If we hit our processing limit, break early
          if (
            maxBlocksToProcess > 0 &&
            totalBlocksProcessed >= maxBlocksToProcess
          ) {
            console.log(
              `Reached maxBlocksToProcess limit (${maxBlocksToProcess}), stopping scan`
            );
            break;
          }
        }

        // Move to the next batch of slots
        end = start - 1;
      }

      console.log(
        `Found ${results.length} relevant transactions in blocks (processed ${totalBlocksProcessed} blocks total)`
      );
      return results;
    } catch (error) {
      console.error("Error searching blocks:", error);
      return [];
    } finally {
      // Always release the lock when done
      this.releaseScanLock(programId, pda);
    }
  }

  /**
   * Helper to safely process transactions with error handling and token filtering
   *
   * Note: This uses getParsedTransaction which might fail for older transactions on non-archive nodes.
   * Always check if your RPC endpoint has adequate history for your lookback period.
   */
  static async processBatchTransactions<T>(
    connection: Connection,
    sigInfos: { signature: string; blockTime: number | null }[],
    processTxFn: (
      tx: any,
      sigInfo: { signature: string; blockTime: number | null }
    ) => T[] | null,
    validationFn?: (tx: any) => boolean
  ): Promise<T[]> {
    if (sigInfos.length === 0) {
      return [];
    }

    const txPromises = sigInfos.map(async (info) => {
      if (!info.signature) return null;

      try {
        const tx = await connection.getParsedTransaction(info.signature, {
          commitment: this.DEFAULT_COMMITMENT as any,
          maxSupportedTransactionVersion: 0,
        });

        if (!tx || !tx.meta || tx.meta.err) return null;

        // Apply additional custom validation if provided
        if (validationFn && !validationFn(tx)) {
          console.debug(
            `Transaction ${info.signature} failed custom validation`
          );
          return null;
        }

        // Let the process function handle the final token pair filtering
        return processTxFn(tx, info);
      } catch (error) {
        console.warn(`Error processing transaction ${info.signature}:`, error);
        return null;
      }
    });

    // Execute all promises
    const txResults = await Promise.all(txPromises);

    // Flatten and filter results
    const filteredResults = txResults
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .flat();

    console.log(
      `Processed ${sigInfos.length} transactions, found ${filteredResults.length} relevant results`
    );
    return filteredResults;
  }

  /**
   * Common method to fetch signatures and process transactions
   * Improved to handle local and mainnet networks with proper token pair filtering
   */
  static async getSignaturesAndProcess<T>(
    provider: AnchorProvider,
    programId: PublicKey,
    globalStatePDA: PublicKey,
    tokenA: PublicKey,
    tokenB: PublicKey,
    fromTimestamp: Date,
    instructionProcessor: (
      tx: any,
      globalPDA: PublicKey,
      tokenA: PublicKey,
      tokenB: PublicKey,
      sigInfo?: { signature: string; blockTime: number | null }
    ) => T[] | null,
    maxBlocksToProcess: number = 0
  ): Promise<T[]> {
    console.log(
      `Looking for transactions for global state: ${globalStatePDA.toString()}`
    );
    console.log(`Token pair: A=${tokenA.toString()}, B=${tokenB.toString()}`);

    // Define a precise custom validation function for program token pair
    const validateTx = (tx: any): boolean => {
      try {
        // 1. Check if the global state is directly involved
        const directGlobalState = tx.transaction.message.accountKeys.some(
          (k: any) => k.pubkey && k.pubkey.equals(globalStatePDA)
        );

        if (directGlobalState) {
          return true;
        }

        // 2. Check if BOTH tokens in correct order are involved in the transaction
        // Make sure all account keys are examined
        const allKeys = tx.transaction.message.accountKeys.map((k: any) =>
          k.pubkey ? k.pubkey : k
        );

        // First check if both tokens exist in the transaction
        const hasTokenA = allKeys.some((k: any) => k.equals(tokenA));
        const hasTokenB = allKeys.some((k: any) => k.equals(tokenB));

        if (!hasTokenA || !hasTokenB) {
          return false; // Both tokens must be present
        }

        // 3. Check if any instruction matches our program and uses both tokens in correct order
        if (tx.transaction.message.instructions) {
          for (const ix of tx.transaction.message.instructions) {
            if (!ix.programId || !ix.programId.equals(programId)) {
              continue;
            }

            // Get accounts used by this instruction
            const ixAccounts =
              ix.accounts?.map((idx: number) => allKeys[idx]) || [];

            // Look for exchange instructions by analyzing the accounts pattern
            // Our program instructions typically have a specific pattern with both tokens
            for (let i = 0; i < ixAccounts.length - 1; i++) {
              // Check for adjacent token appearances in the expected order
              // This is a strong indicator of our specific token pair operation
              if (
                ixAccounts[i]?.equals(tokenA) &&
                ixAccounts[i + 1]?.equals(tokenB)
              ) {
                console.log(
                  `Transaction ${tx.transaction.signatures[0]} uses both tokens in correct order`
                );
                return true;
              }
            }
          }
        }

        return false;
      } catch (error) {
        console.warn("Error validating program transaction:", error);
        return false;
      }
    };

    try {
      // Get transaction signatures using our shared utility (prioritizes PDA-specific search)
      const sigInfos = await TransactionUtils.getTransactionSignatures(
        provider.connection,
        programId,
        globalStatePDA,
        fromTimestamp
      );

      console.log(
        `Found ${sigInfos.length} potential program transactions to analyze`
      );

      // // If no signatures found, search blocks as fallback
      // if (sigInfos.length === 0) {
      //   console.log(
      //     "No program signatures found, falling back to block search"
      //   );

      //   // Use the improved block search with custom validation and tokens as parameters
      //   return await TransactionUtils.searchBlocksForProgramTxs(
      //     provider.connection,
      //     programId,
      //     globalStatePDA,
      //     (tx) => instructionProcessor(tx, globalStatePDA, tokenA, tokenB),
      //     validateTx,
      //     50000,
      //     100000,
      //     maxBlocksToProcess
      //   );
      // }

      // Process the transactions we found with token pair filtering and validation
      return await TransactionUtils.processBatchTransactions(
        provider.connection,
        sigInfos,
        (tx, info) =>
          instructionProcessor(tx, globalStatePDA, tokenA, tokenB, info),
        validateTx
      );
    } catch (error) {
      console.error("Error in getSignaturesAndProcess:", error);
      return [];
    }
  }
}
