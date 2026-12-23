import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import PrivacyProvider from './components/PrivacyProvider.jsx'
import { startAppUpdates } from './lib/appUpdate.js'
import { initMonitoring } from './lib/monitoring.js'
import { watchTyping } from './lib/typing.js'

initMonitoring()
watchTyping()
startAppUpdates()

// No Android o toque longo chega como "contextmenu" e o CSS não o trava. Fica
// de fora o rato (botão direito) e os campos de escrita (colar).
if (window.matchMedia('(pointer: coarse)').matches) {
  document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault()
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PrivacyProvider>
      <App />
    </PrivacyProvider>
  </StrictMode>,
)
