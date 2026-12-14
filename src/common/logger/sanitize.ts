
const SENSITIVE_FIELDS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "accesstoken",
  "refreshtoken",
  "token",
  "authorization",
  "secret",
  "apikey",
  "api_key",
]);

export function sanitizeData(data: unknown): unknown {
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeData(item));
  }

  if (data === null || typeof data !== "object") {
    return data;
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    if (
      SENSITIVE_FIELDS.has(key.toLowerCase())
    ) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = sanitizeData(value);
    }
  }

  return sanitized;
}
