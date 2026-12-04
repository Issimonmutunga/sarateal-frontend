import { readFileSync } from 'node:fs'

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `npm run preview` serves the production build with the same site-wide
// response headers Vercel will send (vercel.json), so a Content-Security-Policy
// mistake shows up locally instead of in production.
function productionHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
  }
  const siteWide = config.headers?.find((rule) => rule.source === '/(.*)')?.headers ?? []

  return Object.fromEntries(
    siteWide
      // Local preview is plain http: drop the https-only directives.
      .filter((header) => header.key !== 'Strict-Transport-Security')
      .map((header) => [header.key, header.value.replace('; upgrade-insecure-requests', '')]),
  )
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Leaflet (map) and KaTeX (formulas) are already split into their own
    // lazily loaded chunks; this only keeps the report honest about them.
    chunkSizeWarningLimit: 600,
  },
  preview: {
    headers: productionHeaders(),
  },
})
