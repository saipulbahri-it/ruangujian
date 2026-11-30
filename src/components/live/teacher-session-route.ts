"use client";

import { useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";

/** Only a navigation preference. Every resource still checks authorization. */
export function teacherSessionHref(path: string, session: string) {
  const [base, hash] = path.split("#", 2);
  const url = new URL(base, "https://navigation.invalid");
  if (session) url.searchParams.set("session", session);
  const search = url.searchParams.toString();
  return url.pathname + (search ? `?${search}` : "") + (hash ? `#${hash}` : "");
}

export function useTeacherSessionRoute() {
  const search = useSearchParams();
  const session = search.get("session") ?? "";
  const setSession = useCallback((id: string, replace = false) => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get("session") ?? "") === id) return;
    if (id) url.searchParams.set("session", id);
    else url.searchParams.delete("session");
    // An attempt belongs to one session; never carry it to another.
    url.searchParams.delete("attempt");
    const href = url.pathname + url.search + url.hash;
    // Next's native History integration updates useSearchParams without remounting
    // forms or issuing a new server navigation. User choices remain in Back/Forward.
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }, []);
  return { session, setSession, href: (path: string) => teacherSessionHref(path, session) };
}

/** Resolve missing/deleted IDs only after a successful list load. */
export function useTeacherSessionSelection<T extends { id: string }>(options: T[] | null | undefined) {
  const route = useTeacherSessionRoute();
  const current = options?.find((option) => option.id === route.session) ?? options?.[0];
  const selected = current?.id ?? "";
  const { session, setSession } = route;
  useEffect(() => {
    if (options?.length && session !== selected) setSession(selected, true);
  }, [options, session, setSession, selected]);
  return { ...route, selected, current };
}
