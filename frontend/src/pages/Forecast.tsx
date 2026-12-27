import { useEffect, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'

type Item = { id: string; name: string; stock: number; forecast: number }
type Result = { month: string; items: Item[]; unavailable: string[] }
type History = { month: string; units: number }

const API = 'http://127.0.0.1:8000'
const num = (n: number) => n.toLocaleString('en-IN')
const label = (m: string) =>
  new Date(`${m.slice(0, 7)}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

export default function Forecast({ businessId }: { businessId: string }) {
  const [result, setResult] = useState<Result | null>(null)
  const [history, setHistory] = useState<History[]>([])
  const [picked, setPicked] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      const { data } = await supabase.auth.getSession()
      const res = await fetch(`${API}/forecast/${businessId}`, {
        headers: { Authorization: `Bearer ${data.session?.access_token}` },
      })
      if (!res.ok) throw new Error()
      setResult(await res.json())
    }
    load().catch(() => setError('Could not load the forecast. Check that the backend is running.'))
  }, [businessId])

  const rows = (result?.items ?? [])
    .map(i => ({
      ...i,
      order: Math.max(0, i.forecast - i.stock),
      days: i.forecast ? Math.floor(i.stock / (i.forecast / 31)) : null,
    }))
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999))
  const selected = rows.find(r => r.id === picked) ?? rows[0]
  const selectedId = selected?.id

  useEffect(() => {
    if (!selectedId) return
    let active = true
    supabase.from('monthly_sales_history').select('month, units')
      .eq('business_id', businessId).eq('product_id', selectedId).order('month')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setError(error.message)
        else setHistory(data)
      })
    return () => { active = false }
  }, [businessId, selectedId])

  if (error) return <p className="mt-4 text-sm text-red-700">{error}</p>
  if (!result) return <p className="mt-4 text-sm text-stone-500">Loading forecast...</p>
  if (!selected) return <p className="mt-4 text-sm">No products can be forecast yet.</p>

  const past = history.filter(h => h.month.slice(0, 7) < result.month).slice(-12)
  const chart = [
    ...past.map((h, i) => ({
      name: label(h.month), actual: h.units,
      forecast: i === past.length - 1 ? h.units : undefined,
    })),
    { name: label(result.month), actual: undefined, forecast: selected.forecast },
  ]
  const stats = [
    ['Forecast demand', `${num(rows.reduce((s, r) => s + r.forecast, 0))} units`],
    ['Suggested order', `${num(rows.reduce((s, r) => s + r.order, 0))} units`],
    ['Under 7 days of stock', `${rows.filter(r => r.days !== null && r.days < 7).length} products`],
  ]
  const shown = rows.filter(r => r.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <section className="mt-4 space-y-4 text-sm">
      <p className="text-stone-500">{label(result.month)} · based on the previous three months of sample data</p>

      <dl className="grid divide-y divide-stone-200 border border-stone-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stats.map(([title, value]) => (
          <div key={title} className="px-4 py-3">
            <dt className="text-xs text-stone-500">{title}</dt>
            <dd className="mt-1 text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">{selected.name}: monthly units</h2>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={chart} margin={{ right: 16 }}>
            <CartesianGrid vertical={false} stroke="#e7e5e4" />
            <XAxis dataKey="name" fontSize={12} tickLine={false} />
            <YAxis fontSize={12} tickLine={false} axisLine={false} width={48} />
            <Tooltip />
            <Legend />
            <Line dataKey="actual" name="Past sales" stroke="#44403c" strokeWidth={2} isAnimationActive={false} />
            <Line dataKey="forecast" name="Forecast" stroke="#047857" strokeWidth={2}
              strokeDasharray="5 4" isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="border border-stone-200 bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 p-3">
          <h2 className="font-semibold">Restocking</h2>
          <input className="w-64 rounded border border-stone-300 px-3 py-1.5" placeholder="Search products"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="max-h-[28rem] overflow-auto">
          <table className="w-full">
            <thead className="sticky top-0 bg-stone-100 text-xs text-stone-600">
              <tr>
                {['Product', 'In stock', 'Forecast', 'Days of cover', 'Suggested order'].map((h, i) => (
                  <th key={h} className={`px-3 py-2 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.id} className={`border-t border-stone-100 ${r.id === selectedId ? 'bg-emerald-50' : 'hover:bg-stone-50'}`}>
                  <td className="px-3 py-1.5">
                    <button className="text-left hover:underline" onClick={() => setPicked(r.id)}>{r.name}</button>
                  </td>
                  <td className="px-3 py-1.5 text-right">{num(r.stock)}</td>
                  <td className="px-3 py-1.5 text-right">{num(r.forecast)}</td>
                  <td className={`px-3 py-1.5 text-right ${r.days !== null && r.days < 7 ? 'font-semibold text-red-700' : ''}`}>
                    {r.days ?? '–'}
                  </td>
                  <td className="px-3 py-1.5 text-right font-medium">{r.order ? num(r.order) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!!result.unavailable.length && (
        <p className="text-stone-500">No forecast for: {result.unavailable.join(', ')}</p>
      )}
    </section>
  )
}