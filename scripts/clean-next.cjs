const fs = require('fs')
const path = require('path')
const dir = path.join(process.cwd(), '.next')
try { fs.rmSync(dir, { recursive: true, force: true }) } catch (e) {
  if (e && (e.code === 'EPERM' || e.code === 'EBUSY' || e.code === 'ENOTEMPTY')) {
    try { fs.rmSync(path.join(dir, 'trace'), { force: true }) } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
  }
}
