import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET =
  process.env["JWT_SECRET"] ||
  process.env["SESSION_SECRET"] ||
  "dev-secret-change-me";

const TOKEN_TTL = "7d";

export interface JwtPayload {
  userId: number;
  email: string;
  role: "admin" | "member";
}

export function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, 12);
}

export function verifyPassword(
  plaintext: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded !== "object" || decoded === null) return null;
    const { userId, email, role } = decoded as Record<string, unknown>;
    if (
      typeof userId !== "number" ||
      typeof email !== "string" ||
      (role !== "admin" && role !== "member")
    ) {
      return null;
    }
    return { userId, email, role };
  } catch {
    return null;
  }
}
