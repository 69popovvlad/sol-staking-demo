use crate::common::*;
use anchor_lang::prelude::*;

pub fn handler(ctx: Context<UpdateGlobal>, new_time_diff: u32) -> Result<()> {
    // Admin check is already done in the accounts structure

    let global_state = &mut ctx.accounts.global_state;
    global_state.bonus_target_time_diff = new_time_diff;

    msg!("Bonus time diff updated to: {}", new_time_diff);

    Ok(())
}
