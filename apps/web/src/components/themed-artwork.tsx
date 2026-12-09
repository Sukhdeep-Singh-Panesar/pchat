import Image from "next/image";

export function ThemedArtwork({ path, size }: { path: string; size: number }) {
  return (
    <>
      <Image src={`${path}-light.svg`} alt="" width={size} height={size} loading="eager" className="dark:hidden" />
      <Image src={`${path}-dark.svg`} alt="" width={size} height={size} loading="eager" className="hidden dark:block" />
    </>
  );
}
