use crate::{
    errors::CustomError,
    state::{GlobalState, ReferrerState},
    GLOBAL_STATE_SEED, REFERRER_SEED,
};
use anchor_lang::prelude::*;
use anchor_spl::{associated_token::AssociatedToken, token_interface::TokenInterface};

/// Update referrer fee basis points
/// This is a separate instruction to avoid issues with batched claiming
pub fn handler(ctx: Context<UpdateReferrerFee>, new_fee_bps: u16) -> Result<()> {
    // Validate fee basis points (0-10000 = 0%-100%)
    require!(new_fee_bps <= 10_000, CustomError::InvalidFeeBasisPoints);

    let referrer_state = &mut ctx.accounts.referrer_state;
    let old_fee_bps = referrer_state.fee_bps;

    // Update the fee
    referrer_state.fee_bps = new_fee_bps;

    msg!(
        "Referrer {} fee updated from {} to {} basis points",
        ctx.accounts.referrer.key(),
        old_fee_bps,
        new_fee_bps
    );

    Ok(())
}

#[derive(Accounts)]
pub struct UpdateReferrerFee<'info> {
    #[account(
        mut,
        address = global_state.admin @ CustomError::Unauthorized,
    )]
    pub admin: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [
            GLOBAL_STATE_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub global_state: Box<Account<'info, GlobalState>>,

    /// CHECK: User for whom we collect referral percentages
    pub referrer: AccountInfo<'info>,

    #[account(
        init_if_needed, 
        payer = payer,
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
