import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import Dashboard from './Dashboard'
import POS from './POS'
import Products from './Products'
import Forecast from './Forecast'
import Purchases from './Purchases'

type Membership = { role: string; businesses: { id: string; name: string } }
type Tab = 'dashboard' | 'pos' | 'products' | 'forecast' | 'purchases'
const tabs: Record<Tab, string> = { dashboard: 'Dashboard', pos: 'Point of sale', products: 'Products', forecast: 'Forecast', purchases: 'Purchases' }

export default function Home({ userId }: { userId: string }) {
  const [member, setMember] = useState<Membership | null>()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [tab, setTab] = useState<Tab>('pos')

  useEffect(() => {
    supabase.from('business_members')
      .select('role, businesses(id, name)')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setMember(data as unknown as Membership | null)
      })
  }, [userId, version])

  async function createBusiness(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('create_business', { p_name: name })
    if (error) setError(error.message)
    else setVersion(v => v + 1)
  }

  return (
    <main className="min-h-screen bg-stone-50 p-8 text-stone-900">
      {error && <p className="mb-4 text-sm text-red-700">{error}</p>}
      {member === undefined && !error && <p>Loading...</p>}
      {member === null && (
        <form onSubmit={createBusiness} className="max-w-sm space-y-3">
          <h1 className="text-xl font-semibold">Set up your business</h1>
          <input className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
            placeholder="Business name" required minLength={2} maxLength={100}
            value={name} onChange={e => setName(e.target.value)} />
          <button className="rounded-md bg-emerald-800 px-4 py-2 text-white">Create business</button>
        </form>
      )}
      {member && (
        <>
          <div className="print:hidden">
            <h1 className="text-2xl font-semibold">{member.businesses.name}</h1>
            <p className="text-stone-600">Signed in as {member.role}</p>
            <nav className="mt-4 flex gap-4 border-b border-stone-200">
              {(Object.keys(tabs) as Tab[]).map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`pb-2 text-sm ${tab === t ? 'border-b-2 border-emerald-800 font-medium' : 'text-stone-500'}`}>
                  {tabs[t]}
                </button>
              ))}
            </nav>
          </div>
          {tab === 'dashboard' && <Dashboard businessId={member.businesses.id} />}
          {tab === 'pos' && <POS businessId={member.businesses.id} businessName={member.businesses.name} />}
          {tab === 'products' && <Products businessId={member.businesses.id} isOwner={member.role === 'owner'} />}
          {tab === 'forecast' && <Forecast businessId={member.businesses.id} />}
          {tab === 'purchases' && member.role === 'owner' && <Purchases businessId={member.businesses.id} />}
        </>
      )}
      <button className="mt-8 text-sm underline print:hidden" onClick={() => supabase.auth.signOut()}>Log out</button>
    </main>
  )
}