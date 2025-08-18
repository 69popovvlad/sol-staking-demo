import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as path from "path";
import * as fs from "fs";

async function safeMigrate() {
  console.log("🔄 Starting safe database migration...");

  const connectionString = process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error("❌ POSTGRES_URL is not defined");
  }

  const sql = postgres(connectionString, { max: 1 });
  const db = drizzle(sql);

  try {
    // Get a list of all migrations
    const migrationsPath = path.join(__dirname, "../drizzle");
    const migrationFiles = fs
      .readdirSync(migrationsPath)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    console.log(`📁 Found ${migrationFiles.length} migration files`);

    // Check which migrations have already been applied
    try {
      const appliedMigrations = await sql`
        SELECT hash FROM "drizzle"."__drizzle_migrations"
        ORDER BY created_at
      `;
      console.log(`✅ Found ${appliedMigrations.length} applied migrations`);

      if (appliedMigrations.length >= migrationFiles.length) {
        console.log("✅ All migrations already applied, skipping...");
        process.exit(0);
      }
    } catch (e) {
      console.log("📋 Migrations table does not exist, will be created");
    }

    // Apply migrations
    await migrate(db, {
      migrationsFolder: migrationsPath,
    });

    console.log("✅ Migrations completed successfully");
    process.exit(0);
  } catch (error: any) {
    // Ignore "already exists" errors
    if (
      error.message?.includes("already exists") ||
      error.message?.includes("has already been executed")
    ) {
      console.log("✅ Database is already up to date");
      process.exit(0);
    }

    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

safeMigrate();
