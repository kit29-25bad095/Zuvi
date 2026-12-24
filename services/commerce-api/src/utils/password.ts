import bcrypt from "bcryptjs";

const DEFAULT_SALT_ROUNDS = 12;
const EVAL_SALT_ROUNDS = 10;

export async function hashPassword(
  plainPassword: string,
  saltRounds: number = DEFAULT_SALT_ROUNDS,
): Promise<string> {
  return bcrypt.hash(plainPassword, saltRounds);
}

export async function hashEvalPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, EVAL_SALT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}
