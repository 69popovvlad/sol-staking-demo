use anchor_lang::prelude::*;

#[account]
pub struct ReferrerState {
    pub fee_bps: u16,         // Current referrer fee in basis points
    pub referrals_count: u32, // Total referrals count
    pub total_claimed: u64,   // Total claimed from

    pub _pda: u16,
}

impl ReferrerState {
    pub const SIZE: usize = 2 + 4 + 8 + 2;

    pub fn initialize_if_needed(&mut self, global_fee_bps: u16) {
        if self.fee_bps == 0 {
            self.fee_bps = global_fee_bps;
        }
    }
}
