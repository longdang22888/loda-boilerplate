import { NextResponse } from "next/server";

// Endpoint healthcheck cho Docker Compose (docker-compose.prod.yml).
export function GET() {
  return NextResponse.json({ status: "ok", timestamp: new Date().toISOString() });
}
