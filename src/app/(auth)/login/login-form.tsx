'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { loginAction } from '@/features/auth/actions'
import { loginSchema, type LoginInput } from '@/features/auth/schemas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'

export function LoginForm({ callbackUrl = '/admin' }: { callbackUrl?: string }) {
  const router = useRouter()
  const [globalError, setGlobalError] = useState<string>('')
  const [isNavigating, setIsNavigating] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginInput) => {
    setGlobalError('')
    let result: Awaited<ReturnType<typeof loginAction>>
    try {
      result = await loginAction(data, callbackUrl)
    } catch {
      setGlobalError('Login belum dapat diproses karena koneksi terputus. Periksa koneksi Anda lalu coba kembali.')
      return
    }

    if (result.error) {
      setGlobalError(result.error)
    } else if (result.redirectTo) {
      setIsNavigating(true)
      router.replace(result.redirectTo)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {globalError ? (
        <div className="rounded-md border border-danger/20 bg-danger-surface px-4 py-3 text-sm font-medium text-danger-foreground" role="alert">
          {globalError}
        </div>
      ) : null}

      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input
          id="email"
          {...register('email')}
          type="email"
          inputMode="email"
          placeholder="Masukkan email admin"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'email-error' : undefined}
        />
      </Field>

      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <PasswordInput
          id="password"
          {...register('password')}
          placeholder="Masukkan password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'password-error' : undefined}
        />
      </Field>

      <Button type="submit" disabled={isSubmitting || isNavigating} className="w-full">
        {isNavigating ? 'Membuka dashboard...' : isSubmitting ? 'Memverifikasi...' : 'Masuk'}
      </Button>
    </form>
  )
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-primary">
        {label}
      </label>
      {children}
      {error ? <p id={`${htmlFor}-error`} className="text-sm font-medium text-danger">{error}</p> : null}
    </div>
  )
}
