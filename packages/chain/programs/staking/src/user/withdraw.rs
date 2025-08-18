use crate::{
    errors::*,
    state::{GlobalState, UserState},
    AUTHORITY_SEED, GLOBAL_STATE_SEED, USER_STATE_SEED,
};
use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

pub fn handler(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    // Check that the token matches the global state
    require!(
        ctx.accounts.staking_mint.key() == ctx.accounts.global_state.staking_mint,
        CustomError::InvalidTokenMint
    );

    let global_state = &mut ctx.accounts.global_state;
    let user_state = &mut ctx.accounts.user_state;

    // Update global state and user rewards
    global_state.update()?;

    // Update user's state (base & bonus rewards)
    user_state.update_rewards(global_state)?;
    let remaining: &[AccountInfo] = unsafe { std::mem::transmute(ctx.remaining_accounts) };
    user_state.update_bonus(global_state, remaining)?;

    // Check that the user has enough tokens
    if user_state.staked_amount < amount {
        return Err(CustomError::InsufficientFunds.into());
    }

    // Update staked amounts
    user_state.staked_amount = user_state
        .staked_amount
        .checked_sub(amount)
        .ok_or(CustomError::NumericalOverflow)?;

    if user_state.staked_amount < global_state.bonus_target_amount {
        user_state.bonus_activated_time = 0;
    }

    global_state.total_staked = global_state
        .total_staked
        .checked_sub(amount)
        .ok_or(CustomError::NumericalOverflow)?;

    // Prepare PDA signature for the global state
    let authority_bump = ctx.bumps.staking_authority;
    let seeds = &[
        AUTHORITY_SEED,
        global_state.staking_mint.as_ref(),
        global_state.rewards_mint.as_ref(),
        &[authority_bump],
    ];
    let signer = &[&seeds[..]];

    // Transfer tokens back to the user
    let decimals = ctx.accounts.staking_mint.decimals;
    let cpi_accounts = TransferChecked {
        mint: ctx.accounts.staking_mint.to_account_info(),
        from: ctx.accounts.staking_pool_account.to_account_info(),
        to: ctx.accounts.user_token_account.to_account_info(),
        authority: ctx.accounts.staking_authority.to_account_info(),
    };

    // Calculate fee amount
    let fee_amount = global_state.calculate_fee(amount)?;
    let transfer_amount = amount
        .checked_sub(fee_amount)
        .ok_or(error!(CustomError::CalculationError))?;

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx: CpiContext<'_, '_, '_, '_, TransferChecked<'_>> =
        CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    transfer_checked(cpi_ctx, transfer_amount, decimals)?;

    msg!("Withdrawn {} tokens", transfer_amount);

    Ok(())
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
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

    #[account(
        mut,
        seeds = [
            USER_STATE_SEED,
            user.key().as_ref(),
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub user_state: Box<Account<'info, UserState>>,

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
