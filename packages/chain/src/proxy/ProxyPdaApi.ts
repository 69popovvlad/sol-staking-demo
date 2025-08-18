import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Proxy } from "../../target/types/proxy";
import { ProxyIDL } from "../index";

const PROXY_GOVERNANCE_SEED = Buffer.from("proxy_governance");
const PROXY_MANAGER_SEED = Buffer.from("proxy_manager");

export class ProxyPdaApi {
  private program: Program<Proxy>;
  private provider: AnchorProvider;

  constructor(provider: AnchorProvider, program?: Program<Proxy>) {
    this.provider = provider;
    this.program = program ?? new Program<Proxy>(ProxyIDL as Proxy, provider);
  }

  /**
   * Helper function to find PDA for governance state
   */
  findGovernanceStatePDA(owner: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [PROXY_GOVERNANCE_SEED, owner.toBuffer()],
      this.program.programId
    );
  }

  /**
   * Helper function to find PDA for proxy manager authority
   */
  findManagerAuthorityPDA(owner: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [PROXY_MANAGER_SEED, owner.toBuffer()],
      this.program.programId
    );
  }
  
  /**
   * Gets the current governance state info
   */
  async getGovernanceInfo(owner: PublicKey) {
    const [pda] = this.findGovernanceStatePDA(owner);
    return this.program.account.proxyGovernance.fetch(pda);
  }
}
