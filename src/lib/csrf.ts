export interface CsrfCheckResult {
  ok: true;
}

export interface CsrfCheckError {
  ok: false;
  status: number;
  error: string;
}

function resolveRequestHost(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost) return forwardedHost.toLowerCase();
  const host = req.headers.get("host")?.trim();
  if (host) return host.toLowerCase();
  try {
    return new URL(req.url).host.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Verifies same-origin browser request headers and optional JSON content type
 * to mitigate CSRF on state-changing cookie-authenticated endpoints.
 */
export function verifySameOrigin(
  req: Request,
  options?: { requireJson?: boolean }
): CsrfCheckResult | CsrfCheckError {
  const secFetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return {
      ok: false,
      status: 403,
      error: "Cross-site requests are not permitted.",
    };
  }

  const expectedHost = resolveRequestHost(req);
  const origin = req.headers.get("origin")?.trim();

  if (origin !== undefined && origin !== null && origin !== "") {
    if (origin.toLowerCase() === "null") {
      return {
        ok: false,
        status: 403,
        error: "Invalid request origin.",
      };
    }
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        return {
          ok: false,
          status: 403,
          error: "Cross-origin requests are not permitted.",
        };
      }
    } catch {
      return {
        ok: false,
        status: 403,
        error: "Malformed request origin.",
      };
    }
  } else {
    const referer = req.headers.get("referer")?.trim();
    if (referer) {
      try {
        const refererHost = new URL(referer).host.toLowerCase();
        if (!expectedHost || refererHost !== expectedHost) {
          return {
            ok: false,
            status: 403,
            error: "Cross-origin referer is not permitted.",
          };
        }
      } catch {
        return {
          ok: false,
          status: 403,
          error: "Malformed request referer.",
        };
      }
    }
  }

  if (options?.requireJson) {
    const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        status: 415,
        error: "Content-Type must be application/json.",
      };
    }
  }

  return { ok: true };
}
