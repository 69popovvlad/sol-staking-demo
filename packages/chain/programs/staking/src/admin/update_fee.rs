use crate::common::*;
use crate::errors::*;
use anchor_lang::prelude::*;

pub fn handler(ctx: Context<UpdateGlobal>, new_fee_basis_points: u64) -> Result<()> {
    // Admin check is already done in the accounts structure

    // Validate that the fee isn't unreasonably high (max 50%)
    require!(new_fee_basis_points <= 50_000, CustomError::FeeTooHigh);

    let global_state = &mut ctx.accounts.global_state;
    global_state.fee_basis_points = new_fee_basis_points;
    msg!(
        "Fee updated to {} basis points",
        global_state.fee_basis_points
    );

    Ok(())
}
