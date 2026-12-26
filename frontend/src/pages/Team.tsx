import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Cashier = { user_id: string; email: string }

export default function Team({ businessId }: { businessId: string }) {
  const [cashiers, setCashiers] = useState<Cashier[]>([])
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    supabase.rpc('list_cashiers', { p_business: businessId }).then(({ data, error }) => {
      if (error) setMessage(error.message)
      else setCashiers(data as Cashier[])
    })
  }, [businessId, version])

  async function add(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('add_cashier', { p_business: businessId, p_email: email })
    if (error) return setMessage(error.message)
    setEmail('')
    setMessage('Cashier added.')
    setVersion(v => v + 1)
  }

  async function remove(userId: string) {
    const { error } = await supabase.from('business_members').delete()
      .eq('business_id', businessId).eq('user_id', userId)
    if (error) return setMessage(error.message)
    setMessage('Cashier removed.')
    setVersion(v => v + 1)
  }

  return (
    <section className="mt-6 max-w-xl space-y-3 rounded-md border border-stone-200 bg-white p-4 text-sm">
      <h2 className="font-semibold">Cashiers</h2>
      <form onSubmit={add} className="flex gap-2">
        <input className="flex-1 rounded-md border border-stone-300 px-3 py-2" type="email" required
          placeholder="Cashier's account email" value={email} onChange={e => setEmail(e.target.value)} />
        <button className="rounded-md bg-emerald-800 px-4 py-2 font-medium text-white">Add cashier</button>
      </form>
      {message && <p>{message}</p>}
      {cashiers.map(c => (
        <div key={c.user_id} className="flex justify-between border-t border-stone-100 pt-2">
          <span>{c.email}</span>
          <button className="underline" onClick={() => remove(c.user_id)}>Remove</button>
        </div>
      ))}
      {!cashiers.length && <p className="text-stone-500">No cashiers yet.</p>}
    </section>
  )
}