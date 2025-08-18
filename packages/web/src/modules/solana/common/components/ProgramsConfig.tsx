export const dynamic = "force-dynamic"; // no SSG/ISR cache, read env at request time

import { ReactNode } from "react";
import Providers from "@/modules/common/providers/components/Providers";

export default function ProgramsConfig({ children }: { children: ReactNode }) {
  const cfg = {
    staking: process.env.STAKING_TOKEN ?? "",
    rewards: process.env.REWARDS_TOKEN ?? "",
    proxyOwner: process.env.PROXY_OWNER ?? "",
    proxySeed: process.env.PROXY_SEED ?? "",
  };

  return <Providers initial={cfg}>{children}</Providers>;
}
