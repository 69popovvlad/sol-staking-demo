use anchor_lang::prelude::*;

#[error_code]
pub enum ContractProxyError {
    #[msg("Unauthorized action")]
    Unauthorized,

    #[msg("Invalid seed length")]
    InvalidSeedLength,

    #[msg("Calculation error")]
    CalculationError,

    #[msg("Invalid PDA")]
    InvalidPDA,
}
