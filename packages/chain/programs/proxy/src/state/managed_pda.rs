use anchor_lang::prelude::*;

#[account]
#[derive(Default)]
pub struct ManagedPDA {
    pub owner: Pubkey,
    pub governance: Pubkey,
    pub seed: Vec<u8>,
    pub bump: u8,
}

impl ManagedPDA {
    pub const SIZE: usize = 32 + // owner
                            32 + // governance
                            4 + 32 + // seed (vector with max 32 bytes)
                            1; // bump
}
