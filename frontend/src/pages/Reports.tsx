import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Low = { id: string; name: string; stock: number; reorder_level: number }
type Sale = {
  receipt_no: number; created_at: string; payment_method: string
  sale_items: { product_name: string; quantity: number; unit_price: number; line_total: number }[]
}

// quotes each value and stops spreadsheet programs running it as a formula
const cell = (v: string | number) => {
  const s = String(v)
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
}
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' })

export default function Reports({ businessId }: { businessId: string }) {
  const [low, setLow] = useState<Low[]>([])
  const [from, setFrom] = useState(() => today().slice(0, 8) + '01')
  const [to, setTo] = useState(today)
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.from('products').select('id, name, stock, reorder_level')
      .eq('business_id', businessId).eq('is_active', true).order('stock')
      .then(({ data, error }) => {
        if (error) setMessage(error.message)
        else setLow(data.filter(p => p.stock <= p.reorder_level))
      })
  }, [businessId])

  async function download() {
    setMessage('')
    const sales: Sale[] = []
    for (let start = 0; ; start += 500) {
      const { data, error } = await supabase.from('sales')
        .select('receipt_no, created_at, payment_method, sale_items(product_name, quantity, unit_price, line_total)')
        .eq('business_id', businessId)
        .gte('created_at', `${from}T00:00:00+05:45`)
        .lte('created_at', `${to}T23:59:59.999+05:45`)
        .order('receipt_no')
        .range(start, start + 499)
      if (error) return setMessage(error.message)
      sales.push(...(data as Sale[]))
      if (data.length < 500) break
    }
    if (!sales.length) return setMessage('No sales in that period.')

    const rows = [
      ['Receipt', 'Date (Nepal time)', 'Payment', 'Product', 'Quantity', 'Unit price', 'Line total'],
      ...sales.flatMap(s => s.sale_items.map(i => [
        s.receipt_no,
        new Date(s.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' }),
        s.payment_method, i.product_name, i.quantity, i.unit_price, i.line_total,
      ])),
    ]
    const csv = '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `sales_${from}_to_${to}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="border border-stone-200 border-l-4 border-l-amber-500 bg-white p-4 text-sm">
        <h2 className="font-semibold">Low stock ({low.length})</h2>
        {low.map(p => (
          <p key={p.id}>{p.name}: {p.stock} left, reorder level {p.reorder_level}</p>
        ))}
        {!low.length && <p>No products need restocking.</p>}
      </div>

      <div className="space-y-2 rounded-md border border-stone-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Sales report</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)}
            className="rounded-md border border-stone-300 px-2 py-1" /></label>
          <label>To <input type="date" value={to} onChange={e => setTo(e.target.value)}
            className="rounded-md border border-stone-300 px-2 py-1" /></label>
          <button onClick={download} className="rounded-md bg-emerald-800 px-4 py-2 font-medium text-white">
            Download CSV
          </button>
        </div>
        {message && <p>{message}</p>}
      </div>
    </>
  )
}