import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'
import Reports from './Reports'

type Month = { month: string; units: number; revenue: number }
type Sale = { id: string; receipt_no: number; total: number; payment_method: string; created_at: string }
type Top = { units: number; revenue: number; products: { name: string } }

const num = (n: number) => Math.round(n).toLocaleString('en-IN')
const rs = (n: number) => `Rs. ${num(n)}`
const label = (m: string) =>
  new Date(`${m}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
const panel = 'border border-stone-200 bg-white p-4'

export default function Dashboard({ businessId }: { businessId: string }) {
  const [months, setMonths] = useState<Month[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [top, setTop] = useState<Top[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('monthly_totals').select('month, units, revenue')
      .eq('business_id', businessId).order('month')
      .then(({ data, error }) => error ? setError(error.message) : setMonths(data as Month[]))
    supabase.from('sales').select('id, receipt_no, total, payment_method, created_at')
      .eq('business_id', businessId).order('created_at', { ascending: false }).limit(8)
      .then(({ data, error }) => error ? setError(error.message) : setSales(data))
  }, [businessId])

  const current = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' }).slice(0, 7) + '-01'
  const past = months.filter(m => m.month < current)
  const last = past.at(-1)
  const before = past.at(-2)
  const now = months.find(m => m.month === current)
  const lastMonth = last?.month

  useEffect(() => {
    if (!lastMonth) return
    supabase.from('monthly_sales_history').select('units, revenue, products(name)')
      .eq('business_id', businessId).eq('month', lastMonth)
      .order('revenue', { ascending: false }).limit(8)
      .then(({ data, error }) => error ? setError(error.message) : setTop(data as unknown as Top[]))
  }, [businessId, lastMonth])

  const change = last && before ? (last.revenue / before.revenue - 1) * 100 : null
  const stats = [
    ['This month so far', rs(now?.revenue ?? 0), 'From POS sales'],
    [last ? `Revenue, ${label(last.month)}` : 'Last month', rs(last?.revenue ?? 0),
      change === null ? '' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}% on the month before`],
    ['Units sold', num(last?.units ?? 0), last ? label(last.month) : ''],
  ]

  return (
    <section className="mt-4 space-y-4 text-sm">
      {error && <p className="text-red-700">{error}</p>}

      <dl className="grid divide-y divide-stone-200 border border-stone-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stats.map(([title, value, note]) => (
          <div key={title} className="px-4 py-3">
            <dt className="text-xs text-stone-500">{title}</dt>
            <dd className="mt-1 text-xl font-semibold">{value}</dd>
            <dd className="text-xs text-stone-500">{note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className={panel}>
          <h2 className="mb-3 font-semibold">Monthly revenue</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={past.slice(-12).map(m => ({ name: label(m.month), revenue: Number(m.revenue) }))}>
              <CartesianGrid vertical={false} stroke="#e7e5e4" />
              <XAxis dataKey="name" fontSize={12} tickLine={false} />
              <YAxis fontSize={12} tickLine={false} axisLine={false} width={56}
                tickFormatter={v => `${(v / 100000).toFixed(0)}L`} />
              <Tooltip formatter={v => rs(Number(v))} />
              <Bar dataKey="revenue" name="Revenue" fill="#047857" maxBarSize={32} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className={panel}>
          <h2 className="mb-2 font-semibold">Top products{last && `, ${label(last.month)}`}</h2>
          {top.map(t => (
            <div key={t.products.name} className="flex justify-between gap-3 border-t border-stone-100 py-1.5">
              <span className="truncate">{t.products.name}</span>
              <span className="whitespace-nowrap font-medium">{rs(t.revenue)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={panel}>
        <h2 className="mb-2 font-semibold">Recent sales</h2>
        {sales.map(s => (
          <div key={s.id} className="grid grid-cols-4 border-t border-stone-100 py-1.5">
            <span>#{s.receipt_no}</span>
            <span>{new Date(s.created_at).toLocaleString('en-GB')}</span>
            <span className="capitalize">{s.payment_method}</span>
            <span className="text-right font-medium">{rs(s.total)}</span>
          </div>
        ))}
        {!sales.length && <p className="text-stone-500">No sales yet.</p>}
      </div>

      <Reports businessId={businessId} />
    </section>
  )
}