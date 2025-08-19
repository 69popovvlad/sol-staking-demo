use anchor_lang::prelude::*;

#[error_code]
pub enum CustomError {
    #[msg("Insufficient funds")]
    InsufficientFunds,
    #[msg("No rewards to claim")]
    NoRewards,
    #[msg("Numerical overflow")]
    NumericalOverflow,
    #[msg("Unauthorized access")]
    Unauthorized,
    #[msg("Invalid token mint")]
    InvalidTokenMint,
    #[msg("Invalid token decimals")]
    InvalidTokenDecimals,
    #[msg("Calculation error")]
    CalculationError,
    #[msg("Fee too high")]
    FeeTooHigh,
    #[msg("No enough chunk space")]
    NoChunkSpace,
    #[msg("Next chunk is required")]
    NextChunkRequired,
    #[msg("Invalid referrer")]
    InvalidReferrer,
    #[msg("Unauthorized referrer")]
    UnauthorizedReferrer,
    #[msg("Invalid fee bps")]
    InvalidFeeBasisPoints,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Requested amount exceeds per-call cap")]
    WithdrawalCapExceeded,
    #[msg("Decimals too large to compute cap safely")]
    DecimalsTooLarge,
    #[msg("Amount arithmetic overflow")]
    AmountOverflow,
}
