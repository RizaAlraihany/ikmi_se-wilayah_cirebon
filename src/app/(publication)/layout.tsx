import { PublicLayout } from '@/app/(public)/_components/public-layout'

export default function PublicationLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <PublicLayout>{children}</PublicLayout>
}
