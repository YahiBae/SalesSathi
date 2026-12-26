import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

type Product = { id: string; sku: string; name: string; price: number; stock: number }
type Line = Product & { qty: number }
type Receipt = {
  receipt_no: number; total: number; payment_method: string
  cash_received: number | null; created_at: string
  sale_items: { id: number; product_name: string; quantity: number; line_total: number }[]
}

const input = 'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm'
const button = 'w-full rounded-md bg-emerald-800 py-2 text-sm font-medium text-white disabled:opacity-50'
const rs = (n: number) => `Rs. ${Number(n).toFixed(2)}`

export default function POS({ businessId, businessName }: { businessId: string; businessName: string }) {
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<Line[]>([])
  const [payment, setPayment] = useState('cash')
  const [cash, setCash] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const requestId = useRef(crypto.randomUUID())

  useEffect(() => {
    supabase.from('products').select('id, sku, name, price, stock')
      .eq('business_id', businessId).eq('is_active', true).order('name')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setProducts(data)
      })
  }, [businessId, version])

  const total = cart.reduce((sum, l) => sum + l.price * l.qty, 0)
  const term = search.toLowerCase()
  const matches = products.filter(p => `${p.name} ${p.sku}`.toLowerCase().includes(term))

  function setQty(p: Product, qty: number) {
    requestId.current = crypto.randomUUID()
    const next = Math.max(0, Math.min(Math.floor(qty), p.stock))
    setCart(c => {
      if (!next) return c.filter(l => l.id !== p.id)
      if (c.some(l => l.id === p.id)) return c.map(l => l.id === p.id ? { ...l, qty: next } : l)
      return [...c, { ...p, qty: next }]
    })
  }

  async function checkout() {
    setBusy(true)
    setError('')
    const { data: saleId, error } = await supabase.rpc('checkout', {
      p_business: businessId,
      p_items: cart.map(l => ({ product_id: l.id, qty: l.qty })),
      p_payment: payment,
      p_request_id: requestId.current,
      p_cash: payment === 'cash' ? Number(cash) : null,
    })
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    const sale = await supabase.from('sales')
      .select('receipt_no, total, payment_method, cash_received, created_at, sale_items(id, product_name, quantity, line_total)')
      .eq('id', saleId).single()
    if (sale.error) setError('Sale saved, but the receipt did not load. Press the button again.')
    else setReceipt(sale.data as Receipt)
    setBusy(false)
  }

  function newSale() {
    requestId.current = crypto.randomUUID()
    setCart([])
    setCash('')
    setSearch('')
    setReceipt(null)
    setVersion(v => v + 1)
  }

  if (receipt) return (
    <section className="mx-auto mt-6 max-w-sm space-y-3">
      <div className="rounded-lg border border-stone-200 bg-white p-6 text-sm">
        <h2 className="text-center text-base font-semibold">{businessName}</h2>
        <p className="text-center text-stone-500">
          Receipt #{receipt.receipt_no} · {new Date(receipt.created_at).toLocaleString()}
        </p>
        <ul className="my-4 space-y-1 border-y border-stone-200 py-3">
          {receipt.sale_items.map(i => (
            <li key={i.id} className="flex justify-between gap-4">
              <span>{i.quantity} × {i.product_name}</span><span>{rs(i.line_total)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between font-semibold"><span>Total</span><span>{rs(receipt.total)}</span></p>
        <p>Paid by {receipt.payment_method}</p>
        {receipt.cash_received !== null && (
          <p>Cash {rs(receipt.cash_received)} · Change {rs(receipt.cash_received - receipt.total)}</p>
        )}
      </div>
      <div className="flex gap-2 print:hidden">
        <button className={button} onClick={() => window.print()}>Print</button>
        <button className={button} onClick={newSale}>New sale</button>
      </div>
    </section>
  )

  return (
    <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        <input className={input} autoFocus placeholder="Search by name or SKU"
          value={search} onChange={e => setSearch(e.target.value)} />
        <ul className="max-h-[65vh] overflow-y-auto rounded-lg border border-stone-200 bg-white">
          {matches.map(p => (
            <li key={p.id}>
              <button disabled={!p.stock || busy}
                onClick={() => setQty(p, (cart.find(l => l.id === p.id)?.qty ?? 0) + 1)}
                className="flex w-full justify-between gap-4 border-b border-stone-100 px-4 py-2 text-left text-sm hover:bg-emerald-50 disabled:opacity-40">
                <span>{p.name}<span className="ml-2 text-stone-400">{p.sku}</span></span>
                <span className="whitespace-nowrap">{rs(p.price)} · {p.stock} left</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <aside className="h-fit space-y-3 rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Current sale</h2>
        {!cart.length && <p className="text-stone-500">Select a product to add it.</p>}
        {cart.map(l => (
          <div key={l.id} className="flex items-center gap-2">
            <span className="flex-1">{l.name}</span>
            <input className="w-16 rounded-md border border-stone-300 px-2 py-1" type="number"
              min="0" max={l.stock} value={l.qty} disabled={busy} aria-label={`Quantity of ${l.name}`}
              onChange={e => setQty(l, Number(e.target.value))} />
            <span className="w-24 text-right">{rs(l.price * l.qty)}</span>
          </div>
        ))}
        <p className="flex justify-between border-t border-stone-200 pt-3 text-lg font-semibold">
          <span>Total</span><span>{rs(total)}</span>
        </p>
        <select className={input} value={payment} disabled={busy}
          onChange={e => { setPayment(e.target.value); requestId.current = crypto.randomUUID() }}>
          <option value="cash">Cash</option>
          <option value="qr">QR</option>
          <option value="card">Card</option>
        </select>
        {payment === 'cash' && (
          <input className={input} type="number" min="0" placeholder="Cash received"
            value={cash} onChange={e => setCash(e.target.value)} />
        )}
        {error && <p className="text-red-700">{error}</p>}
        <button className={button} onClick={checkout}
          disabled={busy || !cart.length || (payment === 'cash' && Number(cash) < total)}>
          {busy ? 'Processing...' : 'Complete sale'}
        </button>
      </aside>
    </section>
  )
}