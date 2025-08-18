CREATE TABLE "referral_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"user" varchar(64) NOT NULL,
	"referral_key" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referral_keys_user_unique" UNIQUE("user"),
	CONSTRAINT "referral_keys_referral_key_unique" UNIQUE("referral_key")
);
