import './globals.css'

export const metadata = {
  title: 'Travel AI',
  description: 'Trova e confronta voli e hotel dal tuo iPhone',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Travel AI'
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  )
}
