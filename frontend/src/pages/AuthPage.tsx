import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

const input = 'w-full rounded-md border border-stone-300 px-3 py-2 text-sm'

export default function AuthPage() {
  const [isSignup, setIsSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const credentials = { email, password }
    const { error } = isSignup
      ? await supabase.auth.signUp(credentials)
      : await supabase.auth.signInWithPassword(credentials)
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <main className="grid min-h-screen place-items-center bg-stone-50 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-lg border border-stone-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-emerald-800">SalesSathi</h1>
        <label className="block text-sm">Email
          <input className={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm">Password
          <input className={input} type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-md bg-emerald-800 py-2 text-sm font-medium text-white disabled:opacity-50">
          {isSignup ? 'Create account' : 'Log in'}
        </button>
        <button type="button" className="text-sm text-stone-600 underline" onClick={() => { setIsSignup(!isSignup); setError('') }}>
          {isSignup ? 'I already have an account' : 'Create a new account'}
        </button>
      </form>
    </main>
  )
}