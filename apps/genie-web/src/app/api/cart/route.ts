import { assertSameOrigin, bffErrorResponse, noStoreJson } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import type { CartView } from "@/lib/schemas/commerce";

export async function GET() {
  try {
    const result = await commerceBffRequest<{ success: true; cart: CartView }>(
      "/api/cart",
      { method: "GET", requiresAuth: true }
    );
    return noStoreJson({ success: true, cart: result.cart });
  } catch (error) {
    return bffErrorResponse(error, "Unable to load your cart.");
  }
}

export async function DELETE(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const result = await commerceBffRequest<{
      success: true;
      clearedItemsCount: number;
      cart: CartView;
    }>("/api/cart", { method: "DELETE", requiresAuth: true });
    return noStoreJson({
      success: true,
      clearedItemsCount: result.clearedItemsCount,
      cart: result.cart,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to clear your cart.");
  }
}
