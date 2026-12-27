import { assertSameOrigin, noStoreJson } from "@/lib/bff-response";
import { clearSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  await clearSessionCookie();
  return noStoreJson({ success: true });
}
