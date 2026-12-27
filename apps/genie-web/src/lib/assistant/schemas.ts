import { z } from "zod";

export class AssistantError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AssistantError";
    this.status = status;
    this.code = code;
  }
}

export const assistantChatRequestSchema = z
  .object({
    message: z
      .string({ message: "Please enter a message." })
      .trim()
      .min(1, "Message cannot be empty.")
      .max(1500, "Message must be 1,500 characters or fewer."),
    conversationId: z
      .string()
      .uuid("Invalid conversation ID.")
      .optional(),
  })
  .strict();

export type AssistantChatRequest = z.infer<typeof assistantChatRequestSchema>;

export interface AssistantRestaurantCard {
  readonly kind: "restaurants";
  readonly restaurants: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly city: string;
    readonly cuisine: string;
    readonly description: string;
    readonly rating: number;
    readonly openHours: string;
    readonly isOpen: boolean;
    readonly priceBand: number;
    readonly href: string;
    readonly hasPromptInjectionWarning?: boolean;
  }>;
  readonly total: number;
}

export interface AssistantDishCard {
  readonly kind: "menu";
  readonly restaurant: {
    readonly id: string;
    readonly name: string;
    readonly city: string;
    readonly cuisine: string;
    readonly isOpen: boolean;
    readonly href: string;
  };
  readonly dishes: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly vegType: string;
    readonly jainFriendly: boolean;
    readonly spiceLevel: number;
    readonly price: number;
    readonly prepMinutes: number;
    readonly rating: number;
    readonly allergens: readonly string[];
    readonly allergenMetadataStatus: "DECLARED" | "MISSING";
  }>;
  readonly hasMissingAllergenMetadata: boolean;
  readonly safetyNote?: string;
}

export interface AssistantCartCard {
  readonly kind: "cart";
  readonly status: "active" | "empty";
  readonly restaurant: {
    readonly id: string;
    readonly name: string;
    readonly city: string;
    readonly isOpen: boolean;
    readonly href: string;
  } | null;
  readonly items: ReadonlyArray<{
    readonly dishId: string;
    readonly name: string;
    readonly quantity: number;
    readonly unitPrice: number;
    readonly lineTotal: number;
    readonly vegType: string;
    readonly jainFriendly: boolean;
    readonly allergens: readonly string[];
    readonly allergenMetadataStatus: "DECLARED" | "MISSING";
  }>;
  readonly subtotal: number;
  readonly itemCount: number;
  readonly currency: "INR";
  readonly hasUncertainAllergenMetadata: boolean;
  readonly allergenSafetyNote?: string;
  readonly href: "/cart";
}

export interface AssistantPreviewCard {
  readonly kind: "order_preview";
  readonly overallStatus: "PASS" | "BLOCK" | "UNCERTAIN";
  readonly canConfirm: boolean;
  readonly requiresExtraConfirmation: boolean;
  readonly passportId: string | null;
  readonly confirmationIdPresent: boolean;
  readonly total: number | null;
  readonly subtotal: number | null;
  readonly deliveryFee: number | null;
  readonly estimatedMinutes: number | null;
  readonly blockingReasons: readonly string[];
  readonly uncertaintyReasons: readonly string[];
  readonly warnings: readonly string[];
  readonly disclaimer: string;
  readonly checkoutHref: "/checkout";
}

export interface AssistantTrackingCard {
  readonly kind: "order_tracking";
  readonly orderId: string;
  readonly status: string;
  readonly currentStage: string;
  readonly stageIndex: number;
  readonly totalStages: number;
  readonly isSimulated: true;
  readonly estimatedDeliveryMinutes: number | null;
  readonly canCancel: boolean;
  readonly cancellationPolicy: string;
  readonly note: string;
  readonly href: string;
}

export interface AssistantApprovalGateCard {
  readonly kind: "approval_gate";
  readonly restrictedTool: "place_order" | "cancel_order";
  readonly title: string;
  readonly explanation: string;
  readonly actionLabel: string;
  readonly actionHref: string;
}

export type AssistantCard =
  | AssistantRestaurantCard
  | AssistantDishCard
  | AssistantCartCard
  | AssistantPreviewCard
  | AssistantTrackingCard
  | AssistantApprovalGateCard;

export interface AssistantToolExecutionRecord {
  readonly toolName: string;
  readonly status: "success" | "error" | "blocked";
  readonly summary: string;
  readonly code?: string;
  readonly durationMs: number;
}

export interface AssistantSafetyNotice {
  readonly level: "info" | "warning" | "blocked";
  readonly code: string;
  readonly message: string;
}

export interface AssistantChatMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly createdAt: string;
  readonly cards?: readonly AssistantCard[];
  readonly toolExecutions?: readonly AssistantToolExecutionRecord[];
  readonly safetyNotices?: readonly AssistantSafetyNotice[];
  readonly modelLabel?: string;
}

export interface AssistantChatResponse {
  readonly success: true;
  readonly conversationId: string;
  readonly message: AssistantChatMessage;
  readonly meta: {
    readonly model: string;
    readonly toolCallsExecuted: number;
    readonly maxToolCalls: number;
    readonly persistence: "session_memory";
  };
}

export interface AssistantStatusResponse {
  readonly success: true;
  readonly geminiConfigured: boolean;
  readonly model: string;
  readonly allowedTools: readonly string[];
  readonly restrictedTools: readonly string[];
  readonly persistence: "session_memory";
  readonly authenticated: boolean;
}
