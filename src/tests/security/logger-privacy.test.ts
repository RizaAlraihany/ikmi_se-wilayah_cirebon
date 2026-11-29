import { logger } from '@/core/monitoring/logger'

describe('application error log privacy', () => {
  afterEach(() => jest.restoreAllMocks())

  it('records a failure category and workflow without exception details', () => {
    const write = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const secret = 'author@example.com phone=081234567890 article body must stay private'

    logger.error(new Error(secret), { workflow: 'writing.submit' })

    expect(write).toHaveBeenCalledTimes(1)
    const line = String(write.mock.calls[0][0])
    expect(line).toContain('"workflow":"writing.submit"')
    expect(line).toContain('"type":"Error"')
    expect(line).not.toContain(secret)
    expect(line).not.toContain('author@example.com')
    expect(line).not.toContain('081234567890')
  })

  it('does not stringify non-Error rejection values', () => {
    const write = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    logger.error('token=private-value')

    expect(String(write.mock.calls[0][0])).toContain('"type":"NonErrorThrown"')
    expect(String(write.mock.calls[0][0])).not.toContain('private-value')
  })
})
