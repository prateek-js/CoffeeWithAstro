import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface MomentBody {
  date: string;
  time: string;
  latitude: number;
  longitude: number;
  houseSystem: "P" | "W";
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] ?? 0);
  return hour <= 23 && minute <= 59 && second <= 59;
}

function validCoordinate(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

function parseMomentBody(value: unknown): MomentBody | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (!validDate(body.date) || !validTime(body.time) ||
      !validCoordinate(body.latitude, -90, 90) ||
      !validCoordinate(body.longitude, -180, 180)) return null;
  const houseSystem = body.houseSystem ?? "P";
  if (houseSystem !== "P" && houseSystem !== "W") return null;
  return {
    date: body.date,
    time: body.time,
    latitude: body.latitude,
    longitude: body.longitude,
    houseSystem,
  };
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const body = parseMomentBody(raw);
  if (!body) return NextResponse.json({ error: "validation_error" }, { status: 422 });

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/chart/moment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        date: body.date,
        time: body.time,
        latitude: body.latitude,
        longitude: body.longitude,
        house_system: body.houseSystem,
      }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const bytes = await upstream.arrayBuffer();
  return new NextResponse(bytes, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "no-store",
    },
  });
}
