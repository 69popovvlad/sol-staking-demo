import Image from "next/image";
import React from "react";
import { getAddressUrl } from "../utils";

export function AddressLink({
  ata,
  rpcEndpoint,
}: {
  ata: string;
  rpcEndpoint: string;
}) {
  return (
    <a
      href={getAddressUrl(ata, rpcEndpoint)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Image
        className="dark:invert"
        src="/link.svg"
        alt="Ata icon"
        width={16}
        height={16}
        priority
      />
    </a>
  );
}
