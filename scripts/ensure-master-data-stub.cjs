const fs = require('fs')
const path = require('path')
const p = path.join(process.cwd(), 'prisma', 'master-data.generated.ts')
if (!fs.existsSync(p)) {
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, "export const masterDataSeed = { departments: [], positions: [], programs: [], members: [], events: [], contentPlans: [] } as const\n")
  console.log('[prebuild] master-data.generated stub created')
}
