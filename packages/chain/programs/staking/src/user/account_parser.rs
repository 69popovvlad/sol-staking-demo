use anchor_lang::prelude::*;

/// Universal collector of accounts of the required type from `remaining_accounts`
///
/// * Nothing panics and does not "drop" the transaction:
/// we simply skip the left account
/// * Can be applied to any accounts that implement
/// `AccountDeserialize + Discriminator`
pub fn collect_accounts<'c, 'info, T>(
    remaining: &'info [AccountInfo<'info>],
) -> Vec<&'c AccountInfo<'info>>
where
    T: AccountSerialize + AccountDeserialize + Discriminator + Clone + Owner,
{
    remaining
        .iter()
        .filter(|ai| {
            // Checking that in the account there is enough data at least to the discriminator
            if ai.data_len() < 8 {
                return false;
            }

            let data = ai.data.borrow();
            &data[..8] == T::DISCRIMINATOR
        })
        .collect()
}
