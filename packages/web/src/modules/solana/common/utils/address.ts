/**
 * Truncate a Solana address for display purposes
 */
export function truncateAddress(address: string, length = 4): string {
  if (!address) return "";
  return `${address.slice(0, length)}...${address.slice(-length)}`;
}

export function getAddressUrl(ata: string, rpcEndpoint: string): string {
  return `https://explorer.solana.com/address/${ata}/?cluster=custom&customUrl=${encodeURIComponent(
    rpcEndpoint
  )}`;
}
