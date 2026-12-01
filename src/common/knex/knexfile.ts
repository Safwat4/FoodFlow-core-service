import type { Knex } from "knex";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const Config: Knex.Config = {
  client: "pg",
  connection: {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
  },
  pool: {
    max: env.db.poolMax,
  },

  migrations: {
    directory: env.db.migrationsDir,
    extension: env.db.migrationsExtension,
  },
  seeds: {
    directory: path.resolve(__dirname, "../../seeds"),
    extension: "ts",
  },
};

export default Config;