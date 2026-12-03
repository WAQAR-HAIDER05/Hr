import { Badge } from '../design-system'
import { codeLabel, codeLook } from '../lib/attendance'

export function StatusBadge({ status }) {
  if (!status) return <Badge tone="neutral">Not marked</Badge>
  const look = codeLook(status)
  const label = codeLabel(status)
  return <Badge tone={look.tone}>{label === status ? status : `${status} ${label}`}</Badge>
}
