import { render } from '@testing-library/react'
import { RegistrationSuccessTokenCleanup } from '@/app/(public)/gabung/success/success-token-cleanup'

describe('RegistrationSuccessTokenCleanup', () => {
  it('clears the retry token only after the confirmation page mounts', () => {
    window.sessionStorage.setItem('ikmi:registration-submit-token', '00000000-0000-4000-8000-000000000001')
    render(<RegistrationSuccessTokenCleanup />)
    expect(window.sessionStorage.getItem('ikmi:registration-submit-token')).toBeNull()
  })
})
