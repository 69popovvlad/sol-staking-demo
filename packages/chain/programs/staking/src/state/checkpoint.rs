use anchor_lang::prelude::*;

pub const CHECKPOINT_SIZE: usize = 40;
pub const HEADER_SIZE_ALIGNED: usize = 8;
pub const MAX_CHECKPOINTS: usize = 200;
pub const CHECKPOINTS_SPACE: usize = 8 // discriminator
  + HEADER_SIZE_ALIGNED
  + CHECKPOINT_SIZE * MAX_CHECKPOINTS;

#[account]
pub struct Checkpoints {
    pub bump: u8,
    pub chunk_id: u8,
    pub current_count: u32,
    pub _pad: [u8; 2],
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub enum CheckpointVersionEnum {
    V1(Checkpoint),
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct Checkpoint {
    pub timestamp: i64,
    pub percentage: u128,
    pub accumulated_per_token: u128,
}