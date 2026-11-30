import { NextResponse } from "next/server";
import { clearedCookie } from "@/lib/auth";

export async function POST(req: Request) {
  const res = NextResponse.redirect(new URL("/login", req.url), 303);
  res.cookies.set(clearedCookie());
  return res;
}
