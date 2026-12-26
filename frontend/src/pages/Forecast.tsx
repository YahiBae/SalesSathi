import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Item = { id: string; name: string; stock: number; forecast: number }
type Result = { month: string; items: Item[]; unavailable: string[] }

const API = 'http://127.0.0.1:8000'

export default function Forecast({ businessId }: { businessId: string }) {
  const [result, setResult] = useState<Result | null>(null)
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

  if (error) return <p className="mt-6 text-sm text-red-700">{error}</p>
  if (!result) return <p className="mt-6 text-sm">Loading forecast...</p>

  const rows = result.items
    .map(i => ({ ...i, order: Math.max(0, i.forecast - i.stock) }))
    .sort((a, b) => b.order - a.order)

  return (
    <section className="mt-6 space-y-3">
      <h2 className="text-lg font-semibold">Demand forecast for {result.month}</h2>
      <p className="text-sm text-stone-600">
        XGBoost estimate from the previous three months of sample history.
        Suggested order = full-month forecast minus current stock.
      </p>
      <div className="overflow-x-auto rounded-md border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 text-stone-500">
            <tr>
              {['Product', 'Forecast units', 'Current stock', 'Suggested order'].map(h => (
                <th key={h} className="px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-b border-stone-100">
                <td className="px-4 py-2">{r.name}</td>
                <td className="px-4 py-2">{r.forecast}</td>
                <td className="px-4 py-2">{r.stock}</td>
                <td className={`px-4 py-2 ${r.order ? 'font-medium text-amber-700' : 'text-stone-400'}`}>
                  {r.order || 'Enough stock'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!result.unavailable.length && (
        <p className="text-sm text-stone-500">Forecast unavailable for: {result.unavailable.join(', ')}</p>
      )}
    </section>
  )
}