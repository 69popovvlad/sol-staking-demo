import { eq } from "drizzle-orm";
import { db } from "../db";
import { referralKeys } from "../schema";

export class ReferralKeyService {
  // Check if referral key exists for wallet address
  static async findByWalletAddress(walletAddress: string) {
    const result = await db
      .select()
      .from(referralKeys)
      .where(eq(referralKeys.user, walletAddress))
      .limit(1);

    return result[0] || null;
  }

  // Create new referral key for wallet
  static async createForWallet(walletAddress: string) {
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      const referralKey = this.generateReferralKey();

      try {
        return await this.create(walletAddress, referralKey);
      } catch (error) {
        if (this.isUniqueConstraintError(error)) {
          attempts++;
          continue;
        }
        throw error;
      }
    }

    throw new Error(
      "Failed to create unique referral key after multiple attempts"
    );
  }

  // Get existing or create new referral key for wallet
  static async getOrCreateForWallet(walletAddress: string) {
    const existing = await this.findByWalletAddress(walletAddress);
    if (existing) {
      return existing;
    }

    return await this.createForWallet(walletAddress);
  }

  // Find referral key record by referral key value
  static async findByReferralKey(referralKey: string) {
    const result = await db
      .select()
      .from(referralKeys)
      .where(eq(referralKeys.referralKey, referralKey))
      .limit(1);

    return result[0] || null;
  }

  // Validate referral key exists
  static async isValidReferralKey(referralKey: string): Promise<boolean> {
    const result = await this.findByReferralKey(referralKey);
    return result !== null;
  }

  private static generateReferralKey(): string {
    const characters = "123456789ABCDEFGHJKMNPQRSTUVWXYZ";
    const length = 7;
    let result = "";

    for (let i = 0; i < length; ++i) {
      result += characters.charAt(
        Math.floor(Math.random() * characters.length)
      );
    }

    return result;
  }

  private static async create(walletAddress: string, referralKey: string) {
    const result = await db
      .insert(referralKeys)
      .values({
        user: walletAddress,
        referralKey: referralKey,
        createdAt: new Date(),
      })
      .returning();

    return result[0];
  }

  private static isUniqueConstraintError(error: any): boolean {
    // PostgreSQL unique constraint violation error code
    return (
      error.code === "23505" ||
      (error.message && error.message.includes("unique constraint")) ||
      (error.message && error.message.includes("duplicate key"))
    );
  }
}
