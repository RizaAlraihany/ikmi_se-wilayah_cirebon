const collator = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' })

function roleRank(positionName: string, isBph: boolean) {
  const title = positionName.trim().toLocaleLowerCase('id-ID')
  if (isBph) {
    if (/^ketua\b/.test(title)) return 0
    if (/^wakil\s+ketua\b/.test(title)) return 1
    if (/^sekretaris\b/.test(title)) return 2
    if (/^bendahara\b/.test(title)) return 3
  } else {
    if (/^(ketua|kepala|koordinator)\b/.test(title)) return 0
    if (/^sekretaris\b/.test(title)) return 1
    if (/^anggota\b/.test(title)) return 2
  }
  return null
}

export function orderStructureMembers<T extends { name: string; positionName: string }>(members: ReadonlyArray<T>, isBph: boolean): T[] {
  return members.map((member, index) => ({ member, index, rank: roleRank(member.positionName, isBph) }))
    .sort((left, right) => {
      if (left.rank === null && right.rank === null) return left.index - right.index
      if (left.rank === null) return 1
      if (right.rank === null) return -1
      return left.rank - right.rank
        || collator.compare(left.member.positionName, right.member.positionName)
        || collator.compare(left.member.name, right.member.name)
        || left.index - right.index
    }).map(({ member }) => member)
}
