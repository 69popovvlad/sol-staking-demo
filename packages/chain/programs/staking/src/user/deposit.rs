use crate::{
    errors::*,
    state::{GlobalState, ReferrerState, UserState},
    AUTHORITY_SEED, GLOBAL_STATE_SEED, USER_STATE_SEED, REFERRER_SEED,
};
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked},
};

pub fn handler(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    // Check that the token matches the global state
    require!(
        ctx.accounts.staking_mint.key() == ctx.accounts.global_state.staking_mint,
        CustomError::InvalidTokenMint
    );

    let global_state = &mut ctx.accounts.global_state;
    let user_state = &mut ctx.accounts.user_state;
    user_state.user = ctx.accounts.user.key();

    let referrer = &ctx.accounts.referrer;
    require!(
        ctx.accounts.user.key() != referrer.key(),
        CustomError::InvalidReferrer
    );

    if user_state.referrer == Pubkey::default() {
        user_state.referrer = referrer.key();

        ctx.accounts.referrer_state.initialize_if_needed(global_state.referral_fee_bps);
        ctx.accounts.referrer_state.referrals_count = ctx.accounts.referrer_state.referrals_count + 1;
    }

    // Update global state and user rewards
    global_state.update()?;

    // Update user's state (base & bonus rewards)
    user_state.update_rewards(global_state)?;
    let remaining: &[AccountInfo] = unsafe { std::mem::transmute(ctx.remaining_accounts) };
    user_state.update_bonus(global_state, remaining)?;

    // Update staked amount
    user_state.staked_amount = user_state
        .staked_amount
        .checked_add(amount)
        .ok_or(CustomError::NumericalOverflow)?;

    if user_state.staked_amount >= global_state.bonus_target_amount
        && user_state.bonus_activated_time <= 0
    {
        user_state.bonus_activated_time = Clock::get()?.unix_timestamp;
    }

    global_state.total_staked = global_state
        .total_staked
        .checked_add(amount)
        .ok_or(CustomError::NumericalOverflow)?;

    // Transfer tokens from the user to the staking PDA using TransferChecked
    let decimals = ctx.accounts.staking_mint.decimals;
    let cpi_accounts = TransferChecked {
        mint: ctx.accounts.staking_mint.to_account_info(),
        from: ctx.accounts.user_token_account.to_account_info(),
        to: ctx.accounts.staking_pool_account.to_account_info(),
        authority: ctx.accounts.user.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
    transfer_checked(cpi_ctx, amount, decimals)?;

    msg!("Deposited {} tokens", amount);

    Ok(())
}

#[derive(Accounts)]
pub struct Deposit<'info> {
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
        init_if_needed,
        payer = user,
        space = 8 + UserState::SIZE,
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
    pub rewards_mint: Box<InterfaceAccount<'info, Mint>>,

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

    /// CHECK: User for whom we collect referral percentages
    pub referrer: AccountInfo<'info>,

    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = rewards_mint,
        associated_token::authority = referrer,
    )]
    pub referrer_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        init_if_needed, 
        payer = user,
        space = 8 + ReferrerState::SIZE,
        seeds = [
            REFERRER_SEED,
            referrer.key().as_ref(),
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub referrer_state: Box<Account<'info, ReferrerState>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
