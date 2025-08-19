use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenInterface};

mod errors;
use errors::*;

mod state;
use state::*;

mod user;
use user::*;

mod admin;
use admin::*;

declare_id!("DjxSGRc3eZo1sAh5wGgzJK5zr4y2HLNPX9DHWxMVchxw");

#[constant]
pub const GLOBAL_STATE_SEED: &[u8] = b"global";

#[constant]
pub const AUTHORITY_SEED: &[u8] = b"authority";

#[constant]
pub const USER_STATE_SEED: &[u8] = b"user";

#[constant]
pub const CHECKPOINTS_SEED: &[u8] = b"checkpoints";

#[constant]
pub const REFERRER_SEED: &[u8] = b"referrer";

#[program]
pub mod staking {
    use super::*;

    pub fn initialize(
        ctx: Context<Initialize>,
        initial_base_rate: u128,  // Fixed-point (e.g., 1e18 equals 1.0)
        initial_bonus_rate: u128, // Fixed-point (e.g., 1e18 equals 1.0)
        initial_bonus_target_amount: u64,
        initial_bonus_target_time_diff: u32,
        initial_fee_basis_points: u64,
        initial_referral_fee_bps: u16,
    ) -> Result<()> {
        // Validate that the fee isn't unreasonably high (max 50%)
        require!(initial_fee_basis_points <= 50_000, CustomError::FeeTooHigh);

        let global_state = &mut ctx.accounts.global_state;

        // Save token and admin data
        global_state.admin = ctx.accounts.admin.key();
        global_state.staking_mint = ctx.accounts.staking_mint.key();
        global_state.rewards_mint = ctx.accounts.rewards_mint.key();

        // Initialize other fields
        global_state.total_staked = 0;
        global_state.base_rate = initial_base_rate;
        global_state.bonus_rate = initial_bonus_rate;
        global_state.last_update = Clock::get()?.unix_timestamp;
        global_state.base_accumulated_per_share = 0;
        global_state.bonus_accumulated_per_share = 0;
        global_state.referral_fee_bps = initial_referral_fee_bps;

        // Create a new checkpoint
        let new_cp = Checkpoint {
            timestamp: Clock::get()?.unix_timestamp,
            percentage: global_state.bonus_rate,
            accumulated_per_token: global_state.bonus_accumulated_per_share,
        };
        global_state.append_checkpoint(&mut ctx.accounts.current_chunk, new_cp)?;

        global_state.current_chunk_id = 0;
        global_state.bonus_target_amount = initial_bonus_target_amount;
        global_state.bonus_target_time_diff = initial_bonus_target_time_diff;

        // Set initial fee (25 = 0.025%)
        global_state.fee_basis_points = initial_fee_basis_points;

        msg!(
            "Staking program initialized for staking token: {:?}",
            global_state.staking_mint
        );
        msg!("Rewards token: {:?}", global_state.rewards_mint);
        msg!("Fee basis points: {}", global_state.fee_basis_points);

        Ok(())
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        claim::handler(ctx)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        deposit::handler(ctx, amount)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        withdraw::handler(ctx, amount)
    }

    pub fn claim_referral(ctx: Context<ClaimReferral>) -> Result<()> {
        claim_referral::handler(ctx)
    }

    //=== Admin only ===//

    pub fn update_fee(ctx: Context<UpdateGlobal>, fee: u64) -> Result<()> {
        update_fee::handler(ctx, fee)
    }

    pub fn update_base_rate(ctx: Context<UpdateGlobal>, rate: u128) -> Result<()> {
        update_base_rate::handler(ctx, rate)
    }

    pub fn update_bonus_rate(ctx: Context<UpdateBonus>, rate: u128) -> Result<()> {
        update_bonus_rate::handler(ctx, rate)
    }

    pub fn update_bonus_time_diff(ctx: Context<UpdateGlobal>, time_diff: u32) -> Result<()> {
        update_bonus_time_diff::handler(ctx, time_diff)
    }

    pub fn update_global_referral_fee_bps(ctx: Context<UpdateGlobal>, bps: u16) -> Result<()> {
        update_global_referral_fee_bps::handler(ctx, bps)
    }

    pub fn claim_referrer_rewards_for_user(
        ctx: Context<ClaimReferralFee>,
    ) -> Result<()> {
        claim_referrer_rewards_for_user::handler(ctx)
    }

        pub fn update_referrer_fee_bps(
        ctx: Context<UpdateReferrerFee>,
        bps: u16,
    ) -> Result<()> {
        update_referrer_fee_bps::handler(ctx, bps)
    }

    pub fn faucet(ctx: Context<Faucet>, amount: u64) -> Result<()> {
        faucet::handler(ctx, amount)
    }

    pub fn withdraw_admin(ctx: Context<WithdrawAdmin>, amount: u64) -> Result<()> {
        withdraw_admin::handler(ctx, amount)
    }
}

//=== Accounts ===//

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init,
        payer = payer,
        space = 8 + GlobalState::SIZE,
        seeds = [
            GLOBAL_STATE_SEED,
            staking_mint.key().as_ref(),
            rewards_mint.key().as_ref()
        ],
        bump,
    )]
    pub global_state: Box<Account<'info, GlobalState>>,

    /// CHECK: PDA authority used to sign transfers
    #[account(
        seeds = [
            AUTHORITY_SEED,
            staking_mint.key().as_ref(),
            rewards_mint.key().as_ref()
        ],
        bump
    )]
    pub staking_authority: AccountInfo<'info>,

    #[account(constraint = staking_mint.decimals ==  rewards_mint.decimals @ CustomError::InvalidTokenDecimals)]
    pub staking_mint: Box<InterfaceAccount<'info, Mint>>,
    pub rewards_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        init_if_needed,
        payer = payer,
        space = CHECKPOINTS_SPACE,
        seeds = [
            CHECKPOINTS_SEED,
            staking_mint.key().as_ref(),
            rewards_mint.key().as_ref(),
            &[0]
        ],
        bump
    )]
    pub current_chunk: Box<Account<'info, Checkpoints>>,

    // System programs
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
