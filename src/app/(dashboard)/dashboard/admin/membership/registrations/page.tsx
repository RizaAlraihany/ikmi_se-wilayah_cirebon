import { redirect } from 'next/navigation'

/** Compatibility target for registration notifications created by older releases. */
export default function LegacyMembershipRegistrationsPage() {
  redirect('/admin/organization/registrations')
}
