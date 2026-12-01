import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyAppearance, getStoredAppearance } from './lib/theme'
import { settleCopiedTab } from './lib/duplicateTab'

applyAppearance(getStoredAppearance())

/* A duplicated or reopened tab copies the signed-in tab's login; it is dropped before anything renders or refreshes,
   so the copy asks for the sign-in like any new tab (lib/duplicateTab.ts). Never takes more than a quarter second. */
void settleCopiedTab().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
