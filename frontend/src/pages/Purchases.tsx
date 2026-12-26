import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Supplier = { id: string; name: string }
type Product = { id: string; name: string; stock: number }
type Line = { product_id: string; name: string; qty: number; cost: number }
type Purchase = { id: string; total: number; created_at: string; suppliers: { name: string } }

const input = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'
const box = 'space-y-3 rounded-md border border-stone-200 bg-white p-4 text-sm'

export default function Purchases({ businessId }: { businessId: string }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [history, setHistory] = useState<Purchase[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const requestId = useRef(crypto.randomUUID())

  useEffect(() => {
    supabase.from('suppliers').select('id, name').eq('business_id', businessId).order('name')
      .then(({ data, error }) => error ? setMessage(error.message) : setSuppliers(data))
    supabase.from('products').select('id, name, stock')
      .eq('business_id', businessId).eq('is_active', true).order('name')
      .then(({ data, error }) => error ? setMessage(error.message) : setProducts(data))
    supabase.from('purchases').select('id, total, created_at, suppliers(name)')
      .eq('business_id', businessId).order('created_at', { ascending: false }).limit(10)
      .then(({ data, error }) => error ? setMessage(error.message) : setHistory(data as unknown as Purchase[]))
  }, [businessId, version])

  async function addSupplier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const { data, error } = await supabase.from('suppliers').insert({
      business_id: businessId,
      name: String(f.get('name')).trim(),
      phone: String(f.get('phone')).trim() || null,
    }).select('id').single()
    if (error) return setMessage(error.message)
    form.reset()
    setSupplierId(data.id)
    setMessage('Supplier added.')
    setVersion(v => v + 1)
  }

  function addLine(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const product = products.find(p => p.id === f.get('product'))
    if (!product) return
    requestId.current = crypto.randomUUID()
    setLines(l => [...l.filter(x => x.product_id !== product.id), {
      product_id: product.id, name: product.name,
      qty: Number(f.get('qty')), cost: Number(f.get('cost')),
    }])
    form.reset()
  }

  async function receive() {
    setBusy(true)
    const { error } = await supabase.rpc('receive_purchase', {
      p_business: businessId,
      p_supplier: supplierId,
      p_items: lines.map(({ product_id, qty, cost }) => ({ product_id, qty, cost })),
      p_request_id: requestId.current,
    })
    if (error) setMessage(error.message)
    else {
      requestId.current = crypto.randomUUID()
      setLines([])
      setMessage('Goods received and stock updated.')
      setVersion(v => v + 1)
    }
    setBusy(false)
  }

  const total = lines.reduce((sum, l) => sum + l.qty * l.cost, 0)

  return (
    <section className="mt-6 max-w-3xl space-y-4">
      {message && <p className="text-sm text-stone-700">{message}</p>}

      <div className={box}>
        <h2 className="font-semibold">Add supplier</h2>
        <form onSubmit={addSupplier} className="flex flex-wrap gap-2">
          <input className={input} name="name" placeholder="Supplier name" required />
          <input className={input} name="phone" placeholder="Phone (optional)" />
          <button className={button}>Add supplier</button>
        </form>
      </div>

      <div className={box}>
        <h2 className="font-semibold">Receive goods</h2>
        <select className={input} value={supplierId} disabled={busy}
          onChange={e => { setSupplierId(e.target.value); requestId.current = crypto.randomUUID() }}>
          <option value="">Select supplier</option>
          {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <form onSubmit={addLine} className="flex flex-wrap gap-2">
          <select className={input} name="product" required>
            <option value="">Select product</option>
            {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.stock} in stock)</option>)}
          </select>
          <input className={`${input} w-28`} name="qty" type="number" min="1" step="1" placeholder="Quantity" required />
          <input className={`${input} w-36`} name="cost" type="number" min="0" step="0.01" placeholder="Unit cost (Rs.)" required />
          <button className={button} disabled={busy}>Add item</button>
        </form>
        {lines.map(l => (
          <div key={l.product_id} className="flex justify-between gap-4 border-t border-stone-100 pt-2">
            <span>{l.qty} × {l.name}</span>
            <span>
              Rs. {(l.qty * l.cost).toFixed(2)}
              <button className="ml-3 underline" disabled={busy}
                onClick={() => { setLines(x => x.filter(y => y !== l)); requestId.current = crypto.randomUUID() }}>
                Remove
              </button>
            </span>
          </div>
        ))}
        <p className="font-semibold">Total: Rs. {total.toFixed(2)}</p>
        <button className={button} onClick={receive} disabled={busy || !supplierId || !lines.length}>
          {busy ? 'Saving...' : 'Receive goods'}
        </button>
      </div>

      <div className={box}>
        <h2 className="font-semibold">Recent purchases</h2>
        {history.map(p => (
          <div key={p.id} className="flex justify-between border-t border-stone-100 pt-2">
            <span>{p.suppliers.name} · {new Date(p.created_at).toLocaleDateString()}</span>
            <span>Rs. {Number(p.total).toFixed(2)}</span>
          </div>
        ))}
        {!history.length && <p className="text-stone-500">No purchases yet.</p>}
      </div>
    </section>
  )
}