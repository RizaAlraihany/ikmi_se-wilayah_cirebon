if (process.env.STRUCTURE_ASSIGNMENT_BACKFILL === '1') {
  const t = setTimeout(() => { console.error('[prebuild] backfill timeout 10s, skipped'); process.exit(0) }, 10000)
  if (t.unref) t.unref()
  process.argv.push('--apply')
  require('./backfill-structure-assignments.cjs')
}
