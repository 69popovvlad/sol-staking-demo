import { Config } from "drizzle-kit";
import * as dotenv from 'dotenv';

dotenv.config();

if (!process.env.POSTGRES_URL) throw new Error("POSTGRES_URL is not set");

export default {
  schema: './dist/schema/*',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.POSTGRES_URL!,
  },
} satisfies Config; 
