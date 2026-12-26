import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'
import Reports from './Reports'

type Month = { month: string; units: number; revenue: number }
type Sale = { id: string; receipt_no: number; total: number; payment_method: string; created_at: string }

const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`
const label = (m: string) =>
  new Date(`${m}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })

export default function Dashboard({ businessId }: { businessId: string }) {
  const [months, setMonths] = useState<Month[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('monthly_totals').select('month, units, revenue')
      .eq('business_id', businessId).order('month')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setMonths(data as Month[])
      })
    supabase.from('sales').select('id, receipt_no, total, payment_method, created_at')
      .eq('business_id', businessId).order('created_at', { ascending: false }).limit(10)
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setSales(data)
      })
  }, [businessId])

  const current = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' }).slice(0, 7) + '-01'
  const past = months.filter(m => m.month < current)
  const last = past.at(-1)
  const now = months.find(m => m.month === current)

  const cards = [
    { title: 'This month so far', value: rs(now?.revenue ?? 0) },
    { title: last ? `Revenue, ${label(last.month)}` : 'Last month', value: rs(last?.revenue ?? 0) },
    { title: last ? `Units sold, ${label(last.month)}` : 'Units', value: (last?.units ?? 0).toLocaleString('en-IN') },
  ]

  return (
    <section className="mt-6 space-y-6">
      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map(c => (
          <div key={c.title} className="rounded-md border border-stone-200 bg-white p-4">
            <p className="text-sm text-stone-500">{c.title}</p>
            <p className="mt-1 text-2xl font-semibold">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-md border border-stone-200 bg-white p-4">
        <h2 className="mb-4 font-semibold">Monthly revenue, last 12 full months</h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={past.slice(-12).map(m => ({ name: label(m.month), revenue: Number(m.revenue) }))}>
            <CartesianGrid vertical={false} stroke="#e7e5e4" />
            <XAxis dataKey="name" fontSize={12} tickLine={false} />
            <YAxis fontSize={12} tickLine={false} axisLine={false} width={80}
              tickFormatter={v => `${Math.round(v / 1000)}k`} />
            <Tooltip formatter={v => rs(Number(v))} />
            <Bar dataKey="revenue" fill="#065f46" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="rounded-md border border-stone-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Recent sales</h2>
        {sales.map(s => (
          <div key={s.id} className="flex justify-between border-t border-stone-100 py-2">
            <span>#{s.receipt_no} · {new Date(s.created_at).toLocaleString()}</span>
            <span>{s.payment_method} · {rs(s.total)}</span>
          </div>
        ))}
        {!sales.length && <p className="text-stone-500">No sales yet.</p>}
      </div>
      <Reports businessId={businessId} />
    </section>
  )
}