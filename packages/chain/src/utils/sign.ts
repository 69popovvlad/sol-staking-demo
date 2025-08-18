import { ConfirmOptions, Keypair } from "@solana/web3.js";

export type SignOptions = {
  signers?: Keypair[];
  confirmOptions?: ConfirmOptions;
};

export async function executeTransaction(
  method: any,
  options?: SignOptions
): Promise<string> {
  if (options?.signers?.length) {
    method = method.signers([...options.signers]);
  }

  return await method.rpc(options?.confirmOptions);
}
