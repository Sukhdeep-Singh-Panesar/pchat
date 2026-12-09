import Image from "next/image";

export function ConversationPreview() {
  return (
    <figure className="min-w-0">
      <div className="hidden lg:block">
        <Image
          src="/landing/preview-desktop-light.webp"
          alt="PChat workspace showing the conversation list and a sample chat with Maya Chen"
          width={2712}
          height={1710}
          sizes="(min-width: 1440px) 904px, (min-width: 1280px) calc(100vw - 536px), calc(100vw - 472px)"
          className="h-auto w-full dark:hidden"
        />
        <Image
          src="/landing/preview-desktop-dark.webp"
          alt="PChat workspace showing the conversation list and a sample chat with Maya Chen"
          width={2712}
          height={1710}
          sizes="(min-width: 1440px) 904px, (min-width: 1280px) calc(100vw - 536px), calc(100vw - 472px)"
          className="hidden h-auto w-full dark:block"
        />
      </div>
      <div className="lg:hidden">
        <Image
          src="/landing/preview-mobile-light.webp"
          alt="Sample PChat conversation with Maya Chen about meeting for coffee"
          width={1026}
          height={744}
          sizes="calc(100vw - 48px)"
          className="h-auto w-full dark:hidden"
        />
        <Image
          src="/landing/preview-mobile-dark.webp"
          alt="Sample PChat conversation with Maya Chen about meeting for coffee"
          width={1026}
          height={744}
          sizes="calc(100vw - 48px)"
          className="hidden h-auto w-full dark:block"
        />
      </div>
    </figure>
  );
}
