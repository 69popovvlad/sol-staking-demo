use crate::{
    errors::*,
    state::{Checkpoint, Checkpoints, CHECKPOINT_SIZE, HEADER_SIZE_ALIGNED, MAX_CHECKPOINTS},
};
use anchor_lang::prelude::*;

#[account]
pub struct GlobalState {
    pub admin: Pubkey,
    pub staking_mint: Pubkey,
    pub rewards_mint: Pubkey,
    pub total_staked: u64,
    pub base_rate: u128,  // Fixed-point (e.g., 1e18 = 100% per second)
    pub bonus_rate: u128, // Fixed-point (e.g., 1e18 = 100% per second)
    pub last_update: i64,
    pub base_accumulated_per_share: u128, // Accumulated rewards per staked token (scaled by ACC_PRECISION)
    pub bonus_accumulated_per_share: u128, // Accumulated rewards per staked token (scaled by ACC_PRECISION)
    pub fee_basis_points: u64,             // fee in basis points * 100 (25 = 0.025%)

    pub current_chunk_id: u8, // Current checkpoints chunk id
    pub bonus_target_amount: u64,
    pub bonus_target_time_diff: u32,
    
    pub referral_fee_bps: u16,
    pub _pad: u8,
}

impl GlobalState {
    // 8 bytes for the discriminator + size of fields
    pub const SIZE: usize = 32 + 32 + 32 + 8 + 16 + 16 + 8 + 16 + 16 + 8 + 1 + 8 + 4 + 2 + 1;
    pub const ACC_PRECISION: u128 = 1_000_000_000_000_000_000; // 1e18

    pub fn update(&mut self) -> Result<()> {
        let current_time = Clock::get()?.unix_timestamp;
        if self.total_staked > 0 {
            let time_diff = current_time - self.last_update;
            if time_diff > 0 {
                msg!("Time diff: {} seconds", time_diff);

                // First calculate (base_rate * time_diff)
                let base_addition = self
                    .base_rate
                    .checked_mul(time_diff as u128)
                    .ok_or(CustomError::NumericalOverflow)?;

                self.base_accumulated_per_share = self
                    .base_accumulated_per_share
                    .checked_add(base_addition)
                    .ok_or(CustomError::NumericalOverflow)?;

                let bonus_addition = self
                    .bonus_rate
                    .checked_mul(time_diff as u128)
                    .ok_or(CustomError::NumericalOverflow)?;

                self.bonus_accumulated_per_share = self
                    .bonus_accumulated_per_share
                    .checked_add(bonus_addition)
                    .ok_or(CustomError::NumericalOverflow)?;

                msg!(
                    "Reward per share addition (scaled): base={} bonus={}",
                    base_addition,
                    bonus_addition
                );

                msg!(
                    "New accumulated per share: base={} bonus={}",
                    self.base_accumulated_per_share,
                    self.bonus_accumulated_per_share
                );
            }
        }
        self.last_update = current_time;
        Ok(())
    }

    pub fn calculate_fee(&self, amount: u64) -> Result<u64> {
        // Calculate fee based on percentage (using 100_000 as basis points multiplier for precision)
        // fee_percentage is stored as basis points * 100 (so 0.025% = 25)
        let fee_amount = (amount as u128)
            .checked_mul(self.fee_basis_points as u128)
            .ok_or(error!(CustomError::CalculationError))?
            .checked_div(100_000)
            .ok_or(error!(CustomError::CalculationError))?;

        Ok(fee_amount as u64)
    }

    pub fn append_checkpoint(
        &self,
        checkpoints: &mut Account<Checkpoints>,
        checkpoint: Checkpoint,
    ) -> Result<()> {
        // Check that there is space for a new checkpoint
        require!(
            checkpoints.current_count < MAX_CHECKPOINTS as u32,
            CustomError::NoChunkSpace
        );

        // Get a pointer to the data after the header
        let account_info = checkpoints.to_account_info();
        let mut data = account_info.data.borrow_mut();

        // Skip discriminator (8 bytes) and header
        let start_offset = 8 + HEADER_SIZE_ALIGNED;
        let checkpoint_offset =
            start_offset + (checkpoints.current_count as usize * CHECKPOINT_SIZE);

        // Checkpoint serialization
        let checkpoint_data = checkpoint.try_to_vec()?;

        // Write data using a memcpy
        data[checkpoint_offset..checkpoint_offset + CHECKPOINT_SIZE]
            .copy_from_slice(&checkpoint_data[..CHECKPOINT_SIZE]);

        // Increase the counter
        checkpoints.current_count += 1;

        Ok(())
    }
}
