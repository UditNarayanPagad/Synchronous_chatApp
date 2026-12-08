import { BrowserRouter } from 'react-router-dom'
import { VoiceCallProvider } from './features/voice-call.jsx'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { Toaster } from 'sonner'
import { SocketProvider } from './context/SocketContext.jsx'

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <SocketProvider>
      <VoiceCallProvider>
        <App />
        <Toaster closeButton />
      </VoiceCallProvider>
    </SocketProvider>
  </BrowserRouter>
)
