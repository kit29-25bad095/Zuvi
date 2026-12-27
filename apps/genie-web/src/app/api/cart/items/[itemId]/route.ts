import { assertSameOrigin, bffErrorResponse, noStoreJson, readBoundedJson, validationErrorResponse } from "@/lib/bff-response";
import { commerceBffRequest } from "@/lib/commerce-bff";
import { uuidSchema } from "@/lib/schemas/account";
import { updateCartItemSchema, type CartItemView, type CartView } from "@/lib/schemas/commerce";

type RouteContext = { params: Promise<{ itemId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { itemId } = await context.params;
  const parsedId = uuidSchema.safeParse(itemId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid cart item ID.");
  }

  const bodyResult = await readBoundedJson(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsedBody = updateCartItemSchema.safeParse(bodyResult.data);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error, "Invalid quantity.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      item: CartItemView;
      cart: CartView;
    }>(`/api/cart/items/${parsedId.data}`, {
      method: "PATCH",
      body: { quantity: parsedBody.data.quantity },
      requiresAuth: true,
    });
    return noStoreJson({ success: true, item: result.item, cart: result.cart });
  } catch (error) {
    return bffErrorResponse(error, "Unable to update cart item quantity.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const { itemId } = await context.params;
  const parsedId = uuidSchema.safeParse(itemId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error, "Invalid cart item ID.");
  }

  try {
    const result = await commerceBffRequest<{
      success: true;
      deletedItemId: string;
      cart: CartView;
    }>(`/api/cart/items/${parsedId.data}`, {
      method: "DELETE",
      requiresAuth: true,
    });
    return noStoreJson({
      success: true,
      deletedItemId: result.deletedItemId,
      cart: result.cart,
    });
  } catch (error) {
    return bffErrorResponse(error, "Unable to remove this item from your cart.");
  }
}
