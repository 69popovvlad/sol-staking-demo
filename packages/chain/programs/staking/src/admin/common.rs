use crate::{errors::CustomError, state::GlobalState, GLOBAL_STATE_SEED};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct UpdateGlobal<'info> {
    #[account(
        mut,
        address = global_state.admin @ CustomError::Unauthorized,
    )]
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [
            GLOBAL_STATE_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref()
        ],
        bump,
    )]
    pub global_state: Box<Account<'info, GlobalState>>,
}
