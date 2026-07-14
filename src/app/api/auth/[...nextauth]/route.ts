// =============================================================================
// src/app/api/auth/[...nextauth]/route.ts
// NextAuth.js — App Router handler.
// Exports GET and POST for the [...nextauth] catch-all route.
// El Psy Kongroo.
// =============================================================================

import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };