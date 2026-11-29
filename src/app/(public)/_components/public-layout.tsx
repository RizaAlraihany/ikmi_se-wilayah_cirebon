import type { ReactNode } from 'react'

import { PublicFooter } from './public-footer'
import { PublicNavbar } from './public-navbar'

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-shell flex min-h-screen w-full flex-col overflow-x-clip bg-background">
      <PublicNavbar />
      {children}
      <PublicFooter />
    </div>
  )
}
