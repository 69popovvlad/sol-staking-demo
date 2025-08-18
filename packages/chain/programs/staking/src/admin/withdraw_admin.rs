use crate::{errors::*, state::GlobalState, AUTHORITY_SEED, GLOBAL_STATE_SEED};
use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

pub fn handler(ctx: Context<WithdrawAdmin>, amount: u64) -> Result<()> {
    // Admin check is already done in the accounts structure

    // Prepare PDA signature
    let authority_bump = ctx.bumps.staking_authority;
    let global_state = &ctx.accounts.global_state;

    let seeds = &[
        AUTHORITY_SEED,
        global_state.staking_mint.as_ref(),
        global_state.rewards_mint.as_ref(),
        &[authority_bump],
    ];
    let signer = &[&seeds[..]];

    // Transfer tokens to the admin
    let decimals = ctx.accounts.token_mint.decimals;
    let cpi_accounts = TransferChecked {
        mint: ctx.accounts.token_mint.to_account_info(),
        from: ctx.accounts.pool_token_account.to_account_info(),
        to: ctx.accounts.recepient_token_account.to_account_info(),
        authority: ctx.accounts.staking_authority.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    transfer_checked(cpi_ctx, amount, decimals)?;

    msg!("Admin withdrew {} tokens", amount);

    Ok(())
}

#[derive(Accounts)]
pub struct WithdrawAdmin<'info> {
    #[account(address = global_state.admin @ CustomError::Unauthorized)]
    pub admin: Signer<'info>,

    /// CHECK: This account is only receiving tokens and doesn't need to sign
    #[account(mut)]
    pub recepient: UncheckedAccount<'info>,

    #[account(
        seeds = [
            GLOBAL_STATE_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub global_state: Box<Account<'info, GlobalState>>,

    /// CHECK: PDA authority used to sign transfers
    #[account(
        seeds = [
            AUTHORITY_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump
    )]
    pub staking_authority: AccountInfo<'info>,

    // Token can be either the staking token or rewards token
    pub token_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = staking_authority,
    )]
    pub pool_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = recepient,
    )]
    pub recepient_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
