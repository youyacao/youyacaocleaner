/// <reference types="vite/client" />

import type { CleanerApi } from '../electron/preload'

declare global {
  interface Window {
    cleaner: CleanerApi
  }
}

declare module '*.png' {
  const src: string
  export default src
}

export {}
