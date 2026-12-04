/**
 * Lightweight __DEV__-guarded logging helpers so hot-path debug logs do not
 * serialize payloads or block the JS thread in production builds.
 */
export function devLog(...args: unknown[]): void {
  if (typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production') {
    console.log(...args);
  }
}

export function devWarn(...args: unknown[]): void {
  if (typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production') {
    console.warn(...args);
  }
}

export function devError(...args: unknown[]): void {
  if (typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production') {
    console.error(...args);
  }
}
