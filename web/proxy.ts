import { NextResponse, type NextRequest } from "next/server";

// HTTP Basic auth for the whole admin (pages, server actions and route handlers).
// Set ADMIN_USER / ADMIN_PASSWORD. Without a password the admin is only reachable in development.

export function proxy(request: NextRequest) {
  const user = process.env.ADMIN_USER ?? "admin";
  const password = process.env.ADMIN_PASSWORD;

  if (!password) {
    if (process.env.NODE_ENV === "development") return NextResponse.next();
    return new NextResponse("ADMIN_PASSWORD is not configured.", { status: 503 });
  }

  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = atob(header.slice(6));
    const separator = decoded.indexOf(":");
    if (separator >= 0 && decoded.slice(0, separator) === user && decoded.slice(separator + 1) === password) {
      return NextResponse.next();
    }
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="world-events-admin", charset="UTF-8"' },
  });
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
