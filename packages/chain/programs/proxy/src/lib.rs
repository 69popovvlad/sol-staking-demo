use anchor_lang::prelude::*;
use anchor_lang::solana_program::{instruction::Instruction, program::invoke_signed};

mod errors;
mod state;

use errors::*;
use state::*;

declare_id!("7zmTp93MHJJACCb2u7K4rRFBnbp49uXw2GsxYkZCAvxi");

#[constant]
pub const PROXY_GOVERNANCE_SEED: &[u8] = b"proxy_governance";

#[constant]
pub const PROXY_MANAGER_SEED: &[u8] = b"proxy_manager";

#[program]
pub mod proxy {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let governance = &mut ctx.accounts.proxy_governance;
        governance.owner = ctx.accounts.authority.key();
        governance.manager = None;
        governance.bump = ctx.bumps.proxy_governance;

        msg!("Proxy governance initialized");
        msg!("Owner: {}", governance.owner);

        Ok(())
    }

    pub fn set_manager(ctx: Context<UpdateGovernance>, new_manager: Option<Pubkey>) -> Result<()> {
        // Check that signer is the owner
        require!(
            ctx.accounts.owner.key() == ctx.accounts.proxy_governance.owner
                && ctx.accounts.authority.key() == ctx.accounts.proxy_governance.owner,
            ContractProxyError::Unauthorized
        );

        // Update manager
        ctx.accounts.proxy_governance.manager = new_manager;

        if let Some(manager) = new_manager {
            msg!("Manager set to: {}", manager);
        } else {
            msg!("Manager removed");
        }

        Ok(())
    }

    pub fn proxy_forward_signed(
        ctx: Context<ProxyForwardSigned>,
        instruction_data: Vec<u8>,
        pda_bump: u8,
    ) -> Result<()> {
        let governance = &ctx.accounts.proxy_governance;

        // Access rights check
        require!(
            ctx.accounts.owner.key() == governance.owner
                && (ctx.accounts.authority.key() == governance.owner
                    || Some(ctx.accounts.authority.key()) == governance.manager),
            ContractProxyError::Unauthorized
        );

        // Create a list of AccountMeta from remaining_accounts,
        // if the account matches pda_authority then force the is_signer flag to true.
        let account_metas: Vec<AccountMeta> = ctx
            .remaining_accounts
            .iter()
            .map(|acc| {
                let is_signer = if acc.key() == ctx.accounts.pda_authority.key() {
                    true
                } else {
                    acc.is_signer
                };
                if acc.is_writable {
                    AccountMeta::new(acc.key(), is_signer)
                } else {
                    AccountMeta::new_readonly(acc.key(), is_signer)
                }
            })
            .collect();

        // Collect a vector of AccountInfo from remaining_accounts
        let cpi_accounts: Vec<AccountInfo> = ctx.remaining_accounts.iter().cloned().collect();

        // Create an instruction for the target program
        let instruction = Instruction {
            program_id: ctx.accounts.original_program.key(),
            accounts: account_metas,
            data: instruction_data,
        };

        // Form the seeds for PDA signature (using owner and bump)
        let seeds = &[
            PROXY_MANAGER_SEED,
            ctx.accounts.owner.key.as_ref(),
            &[pda_bump],
        ];
        let signer_seeds = &[&seeds[..]];

        // Call the target program with PDA signature
        invoke_signed(&instruction, &cpi_accounts, signer_seeds)?;

        msg!("Successfully forwarded signed call to original program");

        Ok(())
    }

    pub fn create_managed_pda(ctx: Context<CreateManagedPDA>, pda_seed: Vec<u8>) -> Result<()> {
        let governance = &ctx.accounts.proxy_governance;

        // Allow creation only by either owner or authorized manager
        require!(
            ctx.accounts.owner.key() == governance.owner
                || Some(ctx.accounts.owner.key()) == governance.manager,
            ContractProxyError::Unauthorized
        );

        // Save information about the created PDA
        let pda_info = &mut ctx.accounts.pda_authority;
        pda_info.owner = ctx.accounts.owner.key();
        pda_info.governance = ctx.accounts.proxy_governance.key();
        pda_info.seed = pda_seed;
        pda_info.bump = ctx.bumps.pda_authority;

        // Log for debugging
        msg!("Created managed PDA with seed: {:?}", pda_info.seed);
        msg!("PDA owner: {:?}", ctx.accounts.owner.key());
        msg!("PDA bump: {}", ctx.bumps.pda_authority);
        msg!("PDA address: {}", ctx.accounts.pda_authority.key());

        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + ProxyGovernance::SIZE,
        seeds = [PROXY_GOVERNANCE_SEED, authority.key().as_ref()],
        bump
    )]
    pub proxy_governance: Account<'info, ProxyGovernance>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateGovernance<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// CHECK: This is the owner account
    pub owner: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [PROXY_GOVERNANCE_SEED, owner.key().as_ref()],
        bump = proxy_governance.bump
    )]
    pub proxy_governance: Account<'info, ProxyGovernance>,
}

#[derive(Accounts)]
pub struct ProxyForwardSigned<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// CHECK: This is the owner account
    pub owner: AccountInfo<'info>,

    #[account(
        seeds = [PROXY_GOVERNANCE_SEED, owner.key().as_ref()],
        bump = proxy_governance.bump
    )]
    pub proxy_governance: Account<'info, ProxyGovernance>,

    /// CHECK: This is the target program account for the CPI call
    pub original_program: UncheckedAccount<'info>,

    /// CHECK: PDA authority used to sign transfers
    #[account(
        seeds = [PROXY_MANAGER_SEED, owner.key().as_ref()],
        bump
    )]
    pub pda_authority: Account<'info, ManagedPDA>,
    // Other accounts required for the CPI call are passed through ctx.remaining_accounts
}

#[derive(Accounts)]
#[instruction(pda_seed: Vec<u8>,)]
pub struct CreateManagedPDA<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        seeds = [PROXY_GOVERNANCE_SEED, owner.key().as_ref()],
        bump = proxy_governance.bump
    )]
    pub proxy_governance: Account<'info, ProxyGovernance>,

    /// CHECK: PDA authority used to sign transfers
    #[account(
        init,
        payer = owner,
        space = 8 + ManagedPDA::SIZE,
        seeds = [PROXY_MANAGER_SEED, owner.key().as_ref()],
        bump
    )]
    pub pda_authority: Account<'info, ManagedPDA>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct AdminAccountMeta {
    pub pubkey: Pubkey,
    pub is_signer: bool,
    pub is_writable: bool,
}
