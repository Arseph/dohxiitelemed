import 'vue-router'

// Injected by vite.config.ts `define`
declare global {
  const __APP_VERSION__: string

  // .env variables the app reads (see .env.example)
  interface ImportMetaEnv {
    readonly VITE_API_BASE_URL?: string
    readonly VITE_SERVER_URL?: string
    readonly VITE_FIREBASE_API_KEY?: string
    readonly VITE_FIREBASE_AUTH_DOMAIN?: string
    readonly VITE_FIREBASE_PROJECT_ID?: string
    readonly VITE_FIREBASE_STORAGE_BUCKET?: string
    readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
    readonly VITE_FIREBASE_APP_ID?: string
    readonly VITE_FIREBASE_VAPID_KEY?: string
  }
}

declare module 'vue-router' {
  interface RouteMeta {
    action?: string
    subject?: string
    layoutWrapperClasses?: string
    navActiveLink?: RouteLocationRaw
    layout?: 'blank' | 'default'
    unauthenticatedOnly?: boolean
    public?: boolean
  }
}
