import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { addCartItemSchema, type CartItemView, type CartView } from "@/lib/schemas/commerce";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = addCartItemSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, "Invalid cart item details.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      item: CartItemView;
      cart: CartView;
    }>("/api/cart/items", {
      method: "POST",
      body: {
        dishId: parsed.data.dishId,
        quantity: parsed.data.quantity,
      },
      requiresAuth: true,
    });
    return noStoreJson(
      { success: true, item: result.item, cart: result.cart },
      201
    );
  } catch (error) {
    return bffErrorResponse(error, "Unable to add this dish to your cart.");
  }
}
