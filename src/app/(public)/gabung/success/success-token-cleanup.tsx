'use client'

import { useEffect } from 'react'

export function RegistrationSuccessTokenCleanup() {
  useEffect(() => {
    try {
      window.sessionStorage.removeItem('ikmi:registration-submit-token')
    } catch {
      // Private browsing may disable storage; the receipt can still render.
    }
  }, [])

  return null
}
