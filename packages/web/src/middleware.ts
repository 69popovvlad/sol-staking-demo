import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  // Check if the admin route is requested
  if (request.nextUrl.pathname.startsWith("/admin")) {

    // In production mode, we block access to admin routes
    if (
      // process.env.NODE_ENV === "production" ||
      process.env.NEXT_PUBLIC_ENABLE_ADMIN !== "true"
    ) {
      // Return 404 or redirect to the main page
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

// Specify on which routes the middleware is triggered
export const config = {
  matcher: ["/admin/:path*"],
};
