import Link from "next/link";

import { ThemedArtwork } from "@/components/themed-artwork";

const marks = {
  mobile: { path: "/brand/pchat-mobile", size: 25.6, box: "size-8" },
  landing: { path: "/landing/pchat", size: 28.8, box: "size-9" },
  auth: { path: "/brand/pchat", size: 32, box: "size-10" },
};

export function PChatBrand({ variant }: { variant: keyof typeof marks }) {
  const { path, size, box } = marks[variant];

  return (
    <Link href="/" className={`inline-flex w-fit items-center text-xl leading-7 font-semibold ${variant === "mobile" ? "gap-2" : "gap-2.5"}`}>
      <span className={`grid shrink-0 place-items-center ${box}`}>
        <ThemedArtwork path={path} size={size} />
      </span>
      PChat
    </Link>
  );
}
