"use client";

import { Suspense, type ReactNode } from "react";
import { Link as NextIntlLink } from "@/src/i18n/routing";
import { useLocaleSwitchHref } from "@/src/hooks/useLocaleSwitchHref";

type LocaleSwitchLinkProps = {
  targetLocale: "en" | "tr";
  className?: string;
  onClick?: () => void;
  children: ReactNode;
};

function LocaleSwitchLinkInner({
  targetLocale,
  className,
  onClick,
  children,
}: LocaleSwitchLinkProps) {
  const languageSwitchHref = useLocaleSwitchHref();

  return (
    <NextIntlLink
      className={className}
      // @ts-ignore next-intl Link accepts dynamic locale switch href object
      href={languageSwitchHref}
      locale={targetLocale}
      rel={targetLocale === "en" ? "nofollow" : undefined}
      data-skip-navigation-progress
      onClick={onClick}
    >
      {children}
    </NextIntlLink>
  );
}

export function LocaleSwitchLink(props: LocaleSwitchLinkProps) {
  return (
    <Suspense
      fallback={
        <NextIntlLink
          className={props.className}
          href="/"
          locale={props.targetLocale}
          rel={props.targetLocale === "en" ? "nofollow" : undefined}
          data-skip-navigation-progress
          onClick={props.onClick}
        >
          {props.children}
        </NextIntlLink>
      }
    >
      <LocaleSwitchLinkInner {...props} />
    </Suspense>
  );
}
