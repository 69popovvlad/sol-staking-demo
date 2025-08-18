use crate::common::*;
use anchor_lang::prelude::*;

pub fn handler(ctx: Context<UpdateGlobal>, new_reward_rate: u128) -> Result<()> {
    // Admin check is already done in the accounts structure

    let global_state = &mut ctx.accounts.global_state;

    // Check that the caller is the admin (verified in the accounts structure)
    global_state.update()?;
    global_state.base_rate = new_reward_rate;

    msg!("Reward rate updated to: {}", new_reward_rate);

    Ok(())
}
