import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { Proxy } from "../../target/types/proxy";
import { ProxyPdaApi } from "./ProxyPdaApi";
import { ProxyIDL } from "../index";
import {
  AccountMeta,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";

export class ProxyApi {
  private program: Program<Proxy>;
  private provider: AnchorProvider;
  private pdaApi: ProxyPdaApi;

  constructor(provider: AnchorProvider, program?: Program<Proxy>) {
    this.provider = provider;
    this.program =
      program ?? (new Program(ProxyIDL as Proxy, provider) as Program<Proxy>);

    this.pdaApi = new ProxyPdaApi(provider, this.program);
  }

  // Initialize the proxy contract
  async initializeInstruction(
    owner: PublicKey
  ): Promise<TransactionInstruction> {
    const [governancePDA, governanceBump] =
      this.pdaApi.findGovernanceStatePDA(owner);

    return this.program.methods
      .initialize()
      .accounts({
        authority: owner,
        // @ts-expect-error TS-2353
        proxyGovernance: governancePDA,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async createManagedPdaInstruction(
    owner: PublicKey,
    pdaSeed: PublicKey
  ): Promise<TransactionInstruction> {
    const [governancePDA, governanceBump] =
      this.pdaApi.findGovernanceStatePDA(owner);
    const [managerPDA, managerBump] =
      this.pdaApi.findManagerAuthorityPDA(owner);

    return this.program.methods
      .createManagedPda(pdaSeed.toBuffer())
      .accounts({
        owner,
        // @ts-expect-error TS-2353
        proxyGovernance: governancePDA,
        pdaAuthority: managerPDA,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async setManagerInstruction(
    authority: PublicKey,
    owner: PublicKey,
    newManager: PublicKey | null
  ): Promise<TransactionInstruction> {
    const [governancePDA, governanceBump] =
      this.pdaApi.findGovernanceStatePDA(owner);

    return this.program.methods
      .setManager(newManager)
      .accounts({
        authority,
        owner,
        // @ts-expect-error TS-2353
        proxyGovernance: governancePDA,
      })
      .instruction();
  }

  async proxyForwardSignedInstruction(
    authority: PublicKey,
    owner: PublicKey,
    originalProgram: PublicKey,
    instructionData: Buffer,
    accounts: Array<AccountMeta>
  ): Promise<TransactionInstruction> {
    const [governancePDA, governanceBump] =
      this.pdaApi.findGovernanceStatePDA(owner);
    const [managerPDA, managerBump] =
      this.pdaApi.findManagerAuthorityPDA(owner);

    return this.program.methods
      .proxyForwardSigned(instructionData, managerBump)
      .accounts({
        authority,
        owner,
        // @ts-expect-error TS-2353
        proxyGovernance: governancePDA,
        originalProgram,
      })
      .remainingAccounts(accounts)
      .instruction();
  }
}
