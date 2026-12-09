import { getServerSession } from "next-auth";
import { options } from "@/app/api/auth/[...nextauth]/options";

// NextAuth derives its URL from VERCEL_URL on Vercel, so NEXTAUTH_URL is only needed elsewhere.
const required = [
  "NEXTAUTH_SECRET",
  ...(process.env.VERCEL ? [] : ["NEXTAUTH_URL"]),
  "LOGIN_EMAIL",
  "LOGIN_PASSWORD",
];

export type AdminAccess =
  | { status: "ok" }
  | { status: "login" }
  | { status: "error"; message: string };

export async function checkAdminAccess(): Promise<AdminAccess> {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) {
    return {
      status: "error",
      message: `The admin area is not configured. Missing environment variables: ${missing.join(", ")}. Add them in your hosting settings and redeploy.`,
    };
  }
  try {
    return (await getServerSession(options)) ? { status: "ok" } : { status: "login" };
  } catch (error) {
    console.error("Admin session check failed:", error);
    return { status: "error", message: "The admin session could not be verified. Check the server logs." };
  }
}
