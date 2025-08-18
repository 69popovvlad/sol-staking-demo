export interface TokenTransfer {
  from: string;
  to: string;
  amount: string;
  mint: string;
}

export interface DecodedInstruction {
  name: string;
  args: Record<string, string>;
}

export interface TransactionResult {
  name: string;
  user: string;
  timestamp: string;
  txHash: string;
  args: Record<string, string>;
  transfers: TokenTransfer[];
}

export interface AdminTransactionResult extends TransactionResult {
  admin: string;
  fee?: string;
  rate?: string;
}
