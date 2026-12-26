import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { LayoutDashboard, LogOut, Package, ShoppingCart, TrendingUp, Truck, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import Dashboard from './Dashboard'
import Forecast from './Forecast'
import POS from './POS'
import Products from './Products'
import Purchases from './Purchases'
import Team from './Team'

type Membership = { role: string; businesses: { id: string; name: string } }
const tabs = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard },
  pos: { label: 'Point of sale', icon: ShoppingCart },
  products: { label: 'Products', icon: Package },
  forecast: { label: 'Forecast', icon: TrendingUp },
  purchases: { label: 'Purchases', icon: Truck },
  team: { label: 'Team', icon: Users },
}
type Tab = keyof typeof tabs
const cashierTabs: Tab[] = ['pos', 'products']

export default function Home({ userId }: { userId: string }) {
  const [member, setMember] = useState<Membership | null>()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [tab, setTab] = useState<Tab>('pos')

  useEffect(() => {
    supabase.from('business_members')
      .select('role, businesses(id, name)')
      .eq('user_id', userId).limit(1).maybeSingle()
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

  if (!member) return (
    <main className="grid min-h-screen place-items-center bg-stone-50 p-4 text-stone-900">
      <div className="w-full max-w-sm space-y-3">
        {error && <p className="text-sm text-red-700">{error}</p>}
        {member === undefined && !error && <p>Loading...</p>}
        {member === null && (
          <form onSubmit={createBusiness} className="space-y-3">
            <h1 className="text-xl font-semibold">Set up your business</h1>
            <p className="text-sm text-stone-600">Joining as a cashier? Ask the owner to add you, then refresh.</p>
            <input className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
              placeholder="Business name" required minLength={2} maxLength={100}
              value={name} onChange={e => setName(e.target.value)} />
            <button className="rounded-md bg-emerald-800 px-4 py-2 text-white">Create business</button>
          </form>
        )}
        <button className="text-sm underline" onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>
    </main>
  )

  const isOwner = member.role === 'owner'
  const visible = isOwner ? (Object.keys(tabs) as Tab[]) : cashierTabs
  const id = member.businesses.id

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 md:flex print:block">
      <aside className="border-b border-stone-200 bg-white md:sticky md:top-0 md:flex md:h-screen md:w-60 md:flex-col md:border-r md:border-b-0 print:hidden">
        <div className="border-b border-stone-200 p-4">
          <p className="font-semibold text-emerald-800">SalesSathi</p>
          <p className="truncate text-sm text-stone-600">{member.businesses.name}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col">
          {visible.map(t => {
            const { label, icon: Icon } = tabs[t]
            return (
              <button key={t} onClick={() => setTab(t)}
                className={`flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm ${tab === t ? 'bg-emerald-50 font-medium text-emerald-900' : 'text-stone-600 hover:bg-stone-100'}`}>
                <Icon size={18} />{label}
              </button>
            )
          })}
        </nav>
        <div className="flex items-center justify-between border-t border-stone-200 p-4 text-sm">
          <span className="text-stone-500 capitalize">{member.role}</span>
          <button className="flex items-center gap-2" onClick={() => supabase.auth.signOut()}>
            <LogOut size={16} />Log out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-4 md:p-8">
        <h1 className="text-xl font-semibold print:hidden">{tabs[tab].label}</h1>
        {tab === 'pos' && <POS businessId={id} businessName={member.businesses.name} />}
        {tab === 'products' && <Products businessId={id} isOwner={isOwner} />}
        {isOwner && tab === 'dashboard' && <Dashboard businessId={id} />}
        {isOwner && tab === 'forecast' && <Forecast businessId={id} />}
        {isOwner && tab === 'purchases' && <Purchases businessId={id} />}
        {isOwner && tab === 'team' && <Team businessId={id} />}
      </main>
    </div>
  )
}