use crate::{
    errors::*,
    state::{GlobalState, ReferrerState, UserState},
    AUTHORITY_SEED, GLOBAL_STATE_SEED, REFERRER_SEED, USER_STATE_SEED,
};
use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

pub fn handler(ctx: Context<ClaimReferral>) -> Result<()> {
    // Check that the rewards token matches the global state
    require!(
        ctx.accounts.rewards_mint.key() == ctx.accounts.global_state.rewards_mint,
        CustomError::InvalidTokenMint
    );

    let global_state = &mut ctx.accounts.global_state;
    let user_state = &mut ctx.accounts.user_state;

    require!(
        user_state.referrer != Pubkey::default(),
        CustomError::InvalidReferrer
    );
    require_keys_eq!(
        ctx.accounts.referrer.key(),
        user_state.referrer,
        CustomError::UnauthorizedReferrer
    );

    // Update global state and user rewards
    global_state.update()?;

    // Update user's state (base & bonus rewards)
    user_state.update_rewards(global_state)?;
    let remaining: &[AccountInfo] = unsafe { std::mem::transmute(ctx.remaining_accounts) };
    user_state.update_bonus(global_state, remaining)?;

    // Check if there are rewards available to claim
    let rewards = user_state.accumulated_base + user_state.accumulated_bonus;
    require!(rewards > 0, CustomError::NoRewards);

    let new_rewards_since_last_claim = rewards
        .checked_sub(user_state.referrer_already_claimed)
        .ok_or(CustomError::NumericalOverflow)?;

    let pending = new_rewards_since_last_claim
        .checked_mul(ctx.accounts.referrer_state.fee_bps as u64)
        .ok_or(CustomError::NumericalOverflow)?
        .checked_div(10_000)
        .ok_or(CustomError::NumericalOverflow)?;
    require!(pending > 0, CustomError::NoRewards);

    // Prepare PDA signature
    let authority_bump = ctx.bumps.staking_authority;
    let seeds = &[
        AUTHORITY_SEED,
        global_state.staking_mint.as_ref(),
        global_state.rewards_mint.as_ref(),
        &[authority_bump],
    ];
    let signer = &[&seeds[..]];

    // Transfer pending to the user
    let decimals = ctx.accounts.rewards_mint.decimals;

    let referral_cpi_accounts = TransferChecked {
        mint: ctx.accounts.rewards_mint.to_account_info(),
        from: ctx.accounts.rewards_pool_account.to_account_info(),
        to: ctx.accounts.referrer_token_account.to_account_info(),
        authority: ctx.accounts.staking_authority.to_account_info(),
    };
    let referral_cpi_program = ctx.accounts.token_program.to_account_info();
    let referral_cpi_ctx =
        CpiContext::new_with_signer(referral_cpi_program, referral_cpi_accounts, signer);
    transfer_checked(referral_cpi_ctx, pending, decimals)?;

    ctx.accounts.referrer_state.total_claimed = ctx
        .accounts
        .referrer_state
        .total_claimed
        .checked_add(pending)
        .ok_or(CustomError::NumericalOverflow)?;

    msg!(
        "Referrer {} claimed {} tokens",
        ctx.accounts.referrer.key(),
        pending
    );

    user_state.referrer_already_claimed = rewards;

    Ok(())
}

#[derive(Accounts)]
pub struct ClaimReferral<'info> {
    #[account(mut)]
    pub referrer: Signer<'info>,

    /// CHECK: User for whom we collect referral percentages
    pub user: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [
            GLOBAL_STATE_SEED,
            global_state.staking_mint.as_ref(),
            rewards_mint.key().as_ref()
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

    pub rewards_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        associated_token::mint = rewards_mint,
        associated_token::authority = user_state.referrer,
    )]
    pub referrer_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        seeds = [
            REFERRER_SEED,
            user_state.referrer.key().as_ref(),
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub referrer_state: Box<Account<'info, ReferrerState>>,

    #[account(
        mut,
        associated_token::mint = rewards_mint,
        associated_token::authority = staking_authority,
    )]
    pub rewards_pool_account: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
