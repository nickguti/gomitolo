import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // la versione dell'app viene da package.json (una sola fonte, usata anche da Android)
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
})
