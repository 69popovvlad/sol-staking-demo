use crate::{
    errors::*,
    state::{GlobalState, UserState},
    AUTHORITY_SEED, GLOBAL_STATE_SEED, USER_STATE_SEED,
};
use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

/// Max whole tokens user can withdraw per call.
const MAX_WITHDRAW_TOKENS: u128 = 200;

pub fn handler(ctx: Context<Faucet>, amount: u64) -> Result<()> {
    // Basic sanity
    require!(amount > 0, CustomError::ZeroAmount);

    // Mint must match global state
    require!(
        ctx.accounts.staking_mint.key() == ctx.accounts.global_state.staking_mint,
        CustomError::InvalidTokenMint
    );

    let global_state = &ctx.accounts.global_state;
    let pool_account = &ctx.accounts.staking_pool_account;

    // Pool must have enough tokens (TokenAccount.amount is in base units)
    require!(
        pool_account.amount >= amount,
        CustomError::InsufficientFunds
    );

    // Compute per-call cap in base units: 200 * 10^decimals
    let decimals: u8 = ctx.accounts.staking_mint.decimals;
    let ten_pow = 10u128
        .checked_pow(decimals as u32)
        .ok_or(CustomError::DecimalsTooLarge)?;
    let cap_base_units = MAX_WITHDRAW_TOKENS
        .checked_mul(ten_pow)
        .ok_or(CustomError::AmountOverflow)?;

    // Enforce cap
    require!(
        (amount as u128) <= cap_base_units,
        CustomError::WithdrawalCapExceeded
    );

    // PDA signer for pool
    let authority_bump = ctx.bumps.staking_authority;
    let seeds = &[
        AUTHORITY_SEED,
        global_state.staking_mint.as_ref(),
        global_state.rewards_mint.as_ref(),
        &[authority_bump],
    ];
    let signer = &[&seeds[..]];

    // Transfer
    let cpi_accounts = TransferChecked {
        mint: ctx.accounts.staking_mint.to_account_info(),
        from: ctx.accounts.staking_pool_account.to_account_info(),
        to: ctx.accounts.user_token_account.to_account_info(),
        authority: ctx.accounts.staking_authority.to_account_info(),
    };
    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

    transfer_checked(cpi_ctx, amount, decimals)?;

    msg!("Faucet {} base units (<= 200 tokens cap)", amount);
    Ok(())
}

#[derive(Accounts)]
pub struct Faucet<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        mut,
        seeds = [
            GLOBAL_STATE_SEED,
            staking_mint.key().as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub global_state: Box<Account<'info, GlobalState>>,

    /// CHECK: Verified in the instruction
    #[account(
        seeds = [
            AUTHORITY_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump
    )]
    pub staking_authority: AccountInfo<'info>,

    pub staking_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = staking_mint,
        associated_token::authority = user,
    )]
    pub user_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = staking_mint,
        associated_token::authority = staking_authority,
    )]
    pub staking_pool_account: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
