import { createHmac, timingSafeEqual } from 'node:crypto'

const RECEIPT_PROOF_PATTERN = /^[a-f0-9]{64}$/

export function createRegistrationReceiptProof(registrationNumber: string, secret: string) {
  return createHmac('sha256', secret)
    .update(`registration-receipt:${registrationNumber}`)
    .digest('hex')
}

export function verifyRegistrationReceiptProof(registrationNumber: string, proof: string | undefined, secret: string) {
  if (!proof || !RECEIPT_PROOF_PATTERN.test(proof)) return false
  const expected = Buffer.from(createRegistrationReceiptProof(registrationNumber, secret), 'hex')
  const received = Buffer.from(proof, 'hex')
  return received.length === expected.length && timingSafeEqual(received, expected)
}
