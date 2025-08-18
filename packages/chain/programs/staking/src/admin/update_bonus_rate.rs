use crate::{
    errors::CustomError,
    state::{Checkpoint, Checkpoints, GlobalState, CHECKPOINTS_SPACE, MAX_CHECKPOINTS},
    CHECKPOINTS_SEED, GLOBAL_STATE_SEED,
};
use anchor_lang::prelude::*;

pub fn handler(ctx: Context<UpdateBonus>, new_bonus_rate: u128) -> Result<()> {
    // Admin check is already done in the accounts structure

    let global_state = &mut ctx.accounts.global_state;

    // Update global state and user rewards
    global_state.update()?;

    // Create a new checkpoint
    let new_cp = Checkpoint {
        timestamp: Clock::get()?.unix_timestamp,
        percentage: global_state.bonus_rate,
        accumulated_per_token: global_state.bonus_accumulated_per_share,
    };

    // Check if the current checkpoint is filled
    if ctx.accounts.current_chunk.current_count == MAX_CHECKPOINTS as u32 {
        // Use next chunk (will be automatically created via init_if_needed)
        if let Some(next_chunks) = &mut ctx.accounts.next_chunk {
            // If account was just created by the program, initialize its fields
            // We check if it's uninitialized by checking if chunk_id doesn't match expected value
            let expected_chunk_id = global_state.current_chunk_id + 1;
            if next_chunks.chunk_id != expected_chunk_id && next_chunks.current_count == 0 {
                next_chunks.bump = ctx.bumps.next_chunk.unwrap();
                next_chunks.chunk_id = expected_chunk_id;
                // next_chunks.current_count = 0;
            }

            global_state.append_checkpoint(next_chunks, new_cp)?;
            global_state.current_chunk_id += 1;
        } else {
            return Err(CustomError::NextChunkRequired.into());
        }
    } else {
        // Write to the current checkpoint (cp0)
        global_state.append_checkpoint(&mut ctx.accounts.current_chunk, new_cp)?;
    }

    // Update the base rate
    global_state.bonus_rate = new_bonus_rate;
    msg!("Bonus rate updated to: {}", new_bonus_rate);

    Ok(())
}

#[derive(Accounts)]
pub struct UpdateBonus<'info> {
    #[account(
        mut,
        address = global_state.admin @ CustomError::Unauthorized,
    )]
    pub admin: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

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

    #[account(
        mut,
        seeds = [
            CHECKPOINTS_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref(),
            &[global_state.current_chunk_id]
        ],
        bump
    )]
    pub current_chunk: Box<Account<'info, Checkpoints>>,

    #[account(
        init_if_needed,
        payer = payer,
        space = CHECKPOINTS_SPACE,
        seeds = [
            CHECKPOINTS_SEED,
            global_state.staking_mint.as_ref(),
            global_state.rewards_mint.as_ref(),
            &[global_state.current_chunk_id + 1]
        ],
        bump,
    )]
    pub next_chunk: Option<Box<Account<'info, Checkpoints>>>,

    pub system_program: Program<'info, System>,
}
