export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function requireAddress(value: unknown): `0x${string}` {
  if (typeof value !== "string" || !/^0x[a-fA-F0-9]{40}$/.test(value)) {
    throw new Error("Expected a valid EVM address");
  }

  return value as `0x${string}`;
}

export function requireHash(value: string): `0x${string}` {
  if (!/^0x[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error("Expected a valid transaction hash");
  }

  return value as `0x${string}`;
}
