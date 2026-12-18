import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { setupNative } from './platform/native'

// Gomitolo — pianificatore 3D di amigurumi. Copyright (c) 2026 nickguti. Licenza MIT.
// Progetto originale: https://github.com/nickguti/gomitolo
setupNative()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
