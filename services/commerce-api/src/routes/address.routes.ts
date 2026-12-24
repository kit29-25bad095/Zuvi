import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  createAddress,
  deleteAddress,
  getAddressByIdForUser,
  listAddresses,
  setDefaultAddress,
  updateAddress,
} from "../services/address.service.js";
import { AppError } from "../utils/errors.js";

const router = Router();

router.use(requireAuth);

const uuidParamSchema = z.object({
  id: z.string().uuid("Invalid address ID format"),
});

const createAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(100).optional(),
    addressLine: z.string().trim().min(1, "addressLine is required").max(500),
    city: z.string().trim().min(1, "city is required").max(100),
    latitude: z
      .number()
      .finite("latitude must be a valid number")
      .min(-90, "latitude must be between -90 and 90")
      .max(90, "latitude must be between -90 and 90"),
    longitude: z
      .number()
      .finite("longitude must be a valid number")
      .min(-180, "longitude must be between -180 and 180")
      .max(180, "longitude must be between -180 and 180"),
    isDefault: z.boolean().optional(),
  })
  .strict();

const updateAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(100).optional(),
    addressLine: z.string().trim().min(1).max(500).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one address field must be provided for update",
  });

function handleAppError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      error: error.code,
      message: error.message,
    });
    return;
  }

  console.error(fallbackMessage, error);
  res.status(500).json({
    success: false,
    error: "INTERNAL_ERROR",
    message: fallbackMessage,
  });
}

router.get("/", async (req, res) => {
  try {
    const items = await listAddresses(req.auth!.id);

    res.json({
      success: true,
      count: items.length,
      addresses: items,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to retrieve addresses");
  }
});

router.get("/:id", async (req, res) => {
  const paramParsed = uuidParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const address = await getAddressByIdForUser(req.auth!.id, paramParsed.data.id);

    res.json({
      success: true,
      address,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to retrieve address");
  }
});

router.post("/", async (req, res) => {
  const parsed = createAddressSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address payload",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const address = await createAddress(req.auth!.id, parsed.data);

    res.status(201).json({
      success: true,
      address,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to create address");
  }
});

async function handleUpdateAddress(req: Request, res: Response) {
  const paramParsed = uuidParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  const bodyParsed = updateAddressSchema.safeParse(req.body);

  if (!bodyParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address update payload",
      details: bodyParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const address = await updateAddress(
      req.auth!.id,
      paramParsed.data.id,
      bodyParsed.data,
    );

    res.json({
      success: true,
      address,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to update address");
  }
}

router.patch("/:id", handleUpdateAddress);
router.put("/:id", handleUpdateAddress);

async function handleSetDefaultAddress(req: Request, res: Response) {
  const paramParsed = uuidParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const address = await setDefaultAddress(req.auth!.id, paramParsed.data.id);

    res.json({
      success: true,
      address,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to set default address");
  }
}

router.post("/:id/default", handleSetDefaultAddress);
router.patch("/:id/default", handleSetDefaultAddress);

router.delete("/:id", async (req, res) => {
  const paramParsed = uuidParamSchema.safeParse(req.params);

  if (!paramParsed.success) {
    res.status(400).json({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Invalid address ID",
      details: paramParsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "id",
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await deleteAddress(req.auth!.id, paramParsed.data.id);

    res.json({
      success: true,
      deletedId: result.deletedId,
    });
  } catch (error) {
    handleAppError(res, error, "Failed to delete address");
  }
});

export default router;
