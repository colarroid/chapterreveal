"use client";

import { useSyncExternalStore } from "react";

const nothing = () => () => {};

/** "Good morning, Sam!" by the time on the person's own device (the server's clock isn't theirs). */
export function Greeting({ name }: { name: string }) {
  const hour = useSyncExternalStore(nothing, () => new Date().getHours(), () => -1);
  const hello = hour < 0 ? "Welcome" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <>
      {hello}
      {name && `, ${name}`}!
    </>
  );
}
