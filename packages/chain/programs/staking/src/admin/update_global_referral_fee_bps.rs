use crate::common::*;
use anchor_lang::prelude::*;

pub fn handler(ctx: Context<UpdateGlobal>, new_referral_fee_bps: u16) -> Result<()> {
    // Admin check is already done in the accounts structure

    let global_state = &mut ctx.accounts.global_state;

    global_state.referral_fee_bps = new_referral_fee_bps;

    msg!("Global referrer fee bps updated to: {}", new_referral_fee_bps);

    Ok(())
}
