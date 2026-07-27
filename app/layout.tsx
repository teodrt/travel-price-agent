import './globals.css'
import './decision-intelligence.css'
import './travel-journey.css'
import TravelSessionBridge from './components/travel-session-bridge'

export const metadata = {
  title: 'Atlas Travel Intelligence',
  description: 'Agente AI che interpreta priorità, confronta scenari e verifica voli e hotel',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Atlas'
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body>
        <TravelSessionBridge />
        {children}
      </body>
    </html>
  )
}
