import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import AppFeedbackHost from './components/AppFeedbackHost.jsx'
import { installGlobalToastAlert } from './utils/feedback.js'

installGlobalToastAlert()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AppFeedbackHost />
    </ErrorBoundary>
  </StrictMode>,
)
