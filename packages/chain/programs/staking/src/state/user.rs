use crate::errors::*;
use crate::global::GlobalState;
use crate::state::{Checkpoint, Checkpoints};
use crate::user::account_parser::collect_accounts;
use anchor_lang::prelude::*;

#[account]
pub struct UserState {
    pub user: Pubkey,
    pub staked_amount: u64,
    pub reward_debt: u128, // User's share of base_accumulated_per_share at the last update (scaled by ACC_PRECISION)
    pub accumulated_base: u64, // Accumulated base rewards in token's smallest units
    pub accumulated_bonus: u64, // Accumulated bonus rewards in token's smallest units
    pub bonus_activated_time: i64, // Timestamp when the user has staked tokens in the amount required to receive the bonus
    pub last_bonus_claim_time: i64, // Timestamp of the last bonus claim
    pub referrer: Pubkey,          // Referrer exists if != Pubkey::default()
    pub referrer_already_claimed: u64, // Already claimed by referrer
}

impl UserState {
    pub const SIZE: usize = 32 + 8 + 16 + 8 + 8 + 8 + 8 + 32 + 8;

    pub fn update_rewards(&mut self, global: &GlobalState) -> Result<()> {
        let accumulated_diff = global
            .base_accumulated_per_share
            .checked_sub(self.reward_debt)
            .ok_or(CustomError::NumericalOverflow)?;

        // Calculate pending rewards:
        // pending = (staked_amount * accumulated_diff) / ACC_PRECISION
        let pending = accumulated_diff
            .checked_mul(self.staked_amount as u128)
            .and_then(|v| v.checked_div(GlobalState::ACC_PRECISION))
            .ok_or(CustomError::NumericalOverflow)?;

        msg!("Current pending rewards (in minimal units): {}", pending);

        if pending > u64::MAX as u128 {
            return Err(CustomError::NumericalOverflow.into());
        }

        self.accumulated_base = self
            .accumulated_base
            .checked_add(pending as u64)
            .ok_or(CustomError::NumericalOverflow)?;

        // Update reward_debt
        self.reward_debt = global.base_accumulated_per_share;

        Ok(())
    }

    pub fn update_bonus<'a>(
        &mut self,
        global: &GlobalState,
        remaining_accounts: &'a [AccountInfo<'a>],
    ) -> Result<()> {
        // Check if bonus is activated for this user
        if self.bonus_activated_time <= 0 {
            return Ok(());
        }

        let current_time = Clock::get()?.unix_timestamp;
        let eligible_time = self.bonus_activated_time + global.bonus_target_time_diff as i64;

        let calculation_start_time = if self.last_bonus_claim_time > eligible_time {
            self.last_bonus_claim_time
        } else {
            eligible_time
        };

        // Check if enough time has passed to start earning bonus
        if current_time <= calculation_start_time {
            return Ok(());
        }

        // Calculate total time eligible for bonus rewards
        let mut remaining_time_diff = current_time - calculation_start_time;

        let mut checkpoints_chunks = collect_accounts::<Checkpoints>(remaining_accounts);
        checkpoints_chunks.sort_by_key(|acc| {
            let data = acc.data.borrow();
            let offset = 8; // discriptor
            let chunk_id_bytes = &data[offset..offset + 8];
            u64::from_le_bytes(chunk_id_bytes.try_into().unwrap_or_default())
        });

        let mut bonus_accumulated_per_share: u128 = 0;

        // Start from current accumulated per share and work backwards through checkpoints
        let mut current_accumulated = global.bonus_accumulated_per_share;
        let mut current_timestamp = current_time;

        // Iterate through checkpoints from newest to oldest
        for chunk in checkpoints_chunks {
            let acc: Account<Checkpoints> = Account::try_from(chunk)?;
            let checkpoints = self.read_checkpoints_from_chunk(&acc)?;

            // Process checkpoints in reverse order (newest to oldest)
            for checkpoint in checkpoints.iter().rev() {
                if remaining_time_diff <= 0 {
                    break;
                }

                let time_between_checkpoints = current_timestamp - checkpoint.timestamp;

                if time_between_checkpoints <= 0 {
                    continue;
                }

                let time_to_use = std::cmp::min(remaining_time_diff, time_between_checkpoints);
                if time_to_use > 0 {
                    // Calculate the accumulated per share difference for this time period
                    let accumulated_diff = current_accumulated
                        .checked_sub(checkpoint.accumulated_per_token)
                        .ok_or(CustomError::NumericalOverflow)?;

                    if time_between_checkpoints >= remaining_time_diff {
                        // If the checkpoint period covers all remaining time, use proportional calculation
                        let proportional_accumulated = accumulated_diff
                            .checked_mul(time_to_use as u128)
                            .and_then(|v| v.checked_div(time_between_checkpoints as u128))
                            .ok_or(CustomError::NumericalOverflow)?;

                        bonus_accumulated_per_share = bonus_accumulated_per_share
                            .checked_add(proportional_accumulated)
                            .ok_or(CustomError::NumericalOverflow)?;

                        remaining_time_diff = 0;
                    } else {
                        // Use full accumulated difference for this period
                        bonus_accumulated_per_share = bonus_accumulated_per_share
                            .checked_add(accumulated_diff)
                            .ok_or(CustomError::NumericalOverflow)?;

                        remaining_time_diff = remaining_time_diff
                            .checked_sub(time_between_checkpoints)
                            .ok_or(CustomError::NumericalOverflow)?;
                    }
                }

                // Move to previous checkpoint
                current_accumulated = checkpoint.accumulated_per_token;
                current_timestamp = checkpoint.timestamp;
            }

            if remaining_time_diff <= 0 {
                break;
            }
        }

        // Convert accumulated per share to actual token amount for the user
        let bonus_rewards = bonus_accumulated_per_share
            .checked_mul(self.staked_amount as u128)
            .and_then(|v| v.checked_div(GlobalState::ACC_PRECISION))
            .ok_or(CustomError::NumericalOverflow)?;

        if bonus_rewards > u64::MAX as u128 {
            return Err(CustomError::NumericalOverflow.into());
        }

        self.accumulated_bonus = self
            .accumulated_bonus
            .checked_add(bonus_rewards as u64)
            .ok_or(CustomError::NumericalOverflow)?;

        msg!("Calculated bonus rewards: {}", bonus_rewards);

        Ok(())
    }

    fn read_checkpoints_from_chunk(&self, chunk: &Account<Checkpoints>) -> Result<Vec<Checkpoint>> {
        let account_info = chunk.to_account_info();
        let data = account_info.data.borrow();

        // Skip discriminator (8 bytes) and header
        let start_offset = 8 + crate::state::HEADER_SIZE_ALIGNED;
        let mut checkpoints = Vec::new();

        for i in 0..chunk.current_count as usize {
            let checkpoint_offset = start_offset + (i * crate::state::CHECKPOINT_SIZE);
            let checkpoint_data =
                &data[checkpoint_offset..checkpoint_offset + crate::state::CHECKPOINT_SIZE];

            // Deserialize checkpoint
            let mut cursor = std::io::Cursor::new(checkpoint_data);
            let checkpoint = Checkpoint::deserialize_reader(&mut cursor)
                .map_err(|_| CustomError::CalculationError)?;

            checkpoints.push(checkpoint);
        }

        Ok(checkpoints)
    }
}
