import { pgTable, varchar, serial, timestamp } from "drizzle-orm/pg-core";

export const referralKeys = pgTable("referral_keys", {
  id: serial("id").primaryKey(),
  user: varchar("user", { length: 64 }).notNull().unique(),
  referralKey: varchar("referral_key", { length: 32 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
