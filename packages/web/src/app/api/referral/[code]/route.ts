import { NextRequest, NextResponse } from "next/server";
import { ReferralKeyService } from "@staking/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  if (!code) {
    return NextResponse.json({ error: "missing code" }, { status: 400 });
  }

  try {
    const record = await ReferralKeyService.findByReferralKey(code);
    if (!record) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }

    return NextResponse.json({ wallet: record.user });
  } catch (e) {
    console.error("Error resolving referral code:", e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
