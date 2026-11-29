import { createRegistrationReceiptProof, verifyRegistrationReceiptProof } from '@/features/registration/receipt-proof'

describe('registration receipt proof', () => {
  const secret = 'registration-receipt-test-secret'
  const reference = 'REG-2026-0042'

  it('creates a deterministic proof that is bound to one reference and secret', () => {
    const proof = createRegistrationReceiptProof(reference, secret)
    expect(proof).toMatch(/^[a-f0-9]{64}$/)
    expect(verifyRegistrationReceiptProof(reference, proof, secret)).toBe(true)
    expect(verifyRegistrationReceiptProof('REG-2026-0043', proof, secret)).toBe(false)
    expect(verifyRegistrationReceiptProof(reference, proof, `${secret}-rotated`)).toBe(false)
  })

  it.each([undefined, '', '0'.repeat(64), 'x'.repeat(64), '0'.repeat(63)])('rejects malformed or forged proof %s', (proof) => {
    expect(verifyRegistrationReceiptProof(reference, proof, secret)).toBe(false)
  })
})
