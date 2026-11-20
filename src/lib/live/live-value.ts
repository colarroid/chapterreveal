"use client";

import { useSyncExternalStore } from "react";

// A value that changes many times a second (the words being heard, before the
// transcriber finishes the line), kept outside React state: only the small
// parts that show it redraw, not the whole console around them. On an older
// laptop the console redrawing on every word was the main work while live.
export class LiveValue<T> {
  private subs = new Set<() => void>();
  constructor(private value: T) {}
  get = (): T => this.value;
  set(next: T) {
    if (Object.is(next, this.value)) return;
    this.value = next;
    for (const s of this.subs) s();
  }
  subscribe = (cb: () => void) => {
    this.subs.add(cb);
    return () => {
      this.subs.delete(cb);
    };
  };
}

/** The value now, redrawing this component (only) when it changes. */
export function useLiveValue<T>(v: LiveValue<T>): T {
  return useSyncExternalStore(v.subscribe, v.get, v.get);
}
