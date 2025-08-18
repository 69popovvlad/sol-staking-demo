use anchor_lang::prelude::*;

#[account]
#[derive(Default)]
pub struct ProxyGovernance {
    pub owner: Pubkey,
    pub manager: Option<Pubkey>,
    pub bump: u8,
}

impl ProxyGovernance {
    pub const SIZE: usize = 32 + // owner
                           33 + // manager (Option<Pubkey>)
                           1; // bump
}
