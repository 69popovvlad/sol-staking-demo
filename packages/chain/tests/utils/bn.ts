import { BN } from "@coral-xyz/anchor";

export function expectBnEqual(a: BN, b: BN) {
  return a.toString() == b.toString();
}
