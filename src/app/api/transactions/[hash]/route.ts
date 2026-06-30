import { jsonError, requireHash } from "@/lib/api";
import { getExplorerTransaction } from "@/lib/chain";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ hash: string }> }
) {
  try {
    const { hash } = await params;
    const transactionHash = requireHash(hash);
    const transaction = await getExplorerTransaction(transactionHash);

    return Response.json(transaction);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load transaction", 400);
  }
}
