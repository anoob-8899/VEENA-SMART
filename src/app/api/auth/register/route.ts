import { NextResponse } from "next/server";

function disabledResponse() {
  return NextResponse.json(
    {
      error:
        "Public registration is disabled. All accounts are created and managed by Veena Driving School office administrators.",
    },
    { status: 403 }
  );
}

export async function GET() {
  return disabledResponse();
}

export async function POST() {
  return disabledResponse();
}
