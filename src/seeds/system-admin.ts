import type { Knex } from "knex";
import { hashPassword } from "../app/auth/utils.ts";
import { SystemRole } from "../app/user/enums.ts";
import { env } from "../common/config/env.ts";

export async function seed(knex: Knex): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The system-admin test seed cannot run in production.");
  }

  const { email, phone, name, password } = env.systemAdmin;
  if (!phone || !name || !password) {
    throw new Error(
      "SYSTEM_ADMIN_PHONE, SYSTEM_ADMIN_NAME, and SYSTEM_ADMIN_PASSWORD are required to run this seed.",
    );
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  await knex("users")
    .insert({
      email,
      phone,
      name,
      password_hash: passwordHash,
      system_role: SystemRole.SYSTEM_ADMIN,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    })
    .onConflict("email")
    .merge({
      phone,
      name,
      password_hash: passwordHash,
      system_role: SystemRole.SYSTEM_ADMIN,
      updated_at: now,
      deleted_at: null,
    });
}
