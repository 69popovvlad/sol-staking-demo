import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

if (!process.env.POSTGRES_URL) {
  throw new Error('POSTGRES_URL is not set in environment variables');
}

const pool = new Pool({ connectionString: process.env.POSTGRES_URL });
export const db = drizzle(pool); 