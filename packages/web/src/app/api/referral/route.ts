import { NextRequest, NextResponse } from "next/server";
import { ReferralKeyService } from "@staking/db";

export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet");
  if (!wallet) {
    return NextResponse.json(
      { error: "wallet param required" },
      { status: 400 }
    );
  }

  try {
    let record = await ReferralKeyService.findByWalletAddress(wallet);
    if (!record) {
      record = await ReferralKeyService.createForWallet(wallet);
    }

    return NextResponse.json(record);
  } catch {
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
