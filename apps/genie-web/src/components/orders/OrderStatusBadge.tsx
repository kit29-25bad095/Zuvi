import React from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  HelpCircle,
  PackageCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { getOrderStatusLabel } from "@/lib/schemas/orders";

export function OrderStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const label = getOrderStatusLabel(status);

  switch (upper) {
    case "PLACED":
      return (
        <Badge variant="neutral">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    case "ACCEPTED":
      return (
        <Badge variant="saffron">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    case "PREPARING":
      return (
        <Badge variant="uncertain">
          <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    case "OUT_FOR_DELIVERY":
      return (
        <Badge variant="coral">
          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    case "DELIVERED":
      return (
        <Badge variant="pass">
          <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    case "CANCELLED":
      return (
        <Badge variant="block">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral">
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </Badge>
      );
  }
}
