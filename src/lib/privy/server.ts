import "server-only";
import { PrivyClient } from "@privy-io/server-auth";
import { publicEnv, serverEnv } from "@/lib/env";

export type VerifiedPrivyUser = {
  userId: string;
  issuer?: string;
};

export async function verifyPrivyRequest(request: Request): Promise<VerifiedPrivyUser> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;

  if (!token) {
    throw new Error("Missing Privy bearer token");
  }

  if (!publicEnv.privyAppId || !serverEnv.privyAppSecret) {
    throw new Error("Missing Privy server configuration");
  }

  const client = new PrivyClient(publicEnv.privyAppId, serverEnv.privyAppSecret);
  const claims = await client.verifyAuthToken(token);

  return {
    userId: claims.userId,
    issuer: claims.issuer
  };
}
