import { NextResponse } from "next/server";

const SERVICE_UNAVAILABLE_RESPONSE = {
  detail:
    "Tripora backend API is not configured. Set INTERNAL_API_URL (and optionally NEXT_PUBLIC_API_URL) in your Vercel project environment variables to point to your deployed FastAPI service.",
};

function handleMissingBackend() {
  return NextResponse.json(SERVICE_UNAVAILABLE_RESPONSE, { status: 503 });
}

export const GET = handleMissingBackend;
export const POST = handleMissingBackend;
export const PUT = handleMissingBackend;
export const PATCH = handleMissingBackend;
export const DELETE = handleMissingBackend;
export const OPTIONS = handleMissingBackend;
