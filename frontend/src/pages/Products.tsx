import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Product = {
  id: string; sku: string; name: string; price: number
  stock: number; reorder_level: number; categories: { name: string } | null
}

const input = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm'
const button = 'rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white'

export default function Products({ businessId, isOwner }: { businessId: string; isOwner: boolean }) {
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    supabase.from('products')
      .select('id, sku, name, price, stock, reorder_level, categories(name)')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('sku')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setProducts(data as unknown as Product[])
      })
  }, [businessId, version])

  async function categoryId(name: string) {
    const found = await supabase.from('categories').select('id')
      .eq('business_id', businessId).eq('name', name).maybeSingle()
    if (found.error) throw found.error
    if (found.data) return found.data.id
    const created = await supabase.from('categories')
      .insert({ business_id: businessId, name }).select('id').single()
    if (created.error) throw created.error
    return created.data.id
  }

  async function addProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const text = (key: string) => String(f.get(key)).trim()
    setError('')
    try {
      const { error } = await supabase.from('products').insert({
        business_id: businessId,
        category_id: await categoryId(text('category')),
        sku: text('sku'),
        model_sku: text('model_sku') || null,
        name: text('name'),
        price: Number(text('price')),
      })
      if (error) throw error
      form.reset()
      setVersion(v => v + 1)
    } catch (err) {
      setError((err as { message: string }).message)
    }
  }

  async function adjust(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault()
    const form = e.currentTarget
    const change = Number(new FormData(form).get('change'))
    if (!change) return
    setError('')
    const { error } = await supabase.rpc('adjust_stock', { p_product: id, p_change: change })
    if (error) setError(error.message)
    else {
      form.reset()
      setVersion(v => v + 1)
    }
  }

  return (
    <section className="mt-6 space-y-4">
      <h2 className="text-lg font-semibold">Products</h2>
      {error && <p className="text-sm text-red-700">{error}</p>}

      {isOwner && (
        <form onSubmit={addProduct} className="flex flex-wrap gap-2">
          <input className={input} name="sku" placeholder="SKU" required />
          <input className={input} name="name" placeholder="Product name" required />
          <input className={input} name="category" placeholder="Category" required />
          <input className={input} name="price" type="number" min="0" step="0.01" placeholder="Price (Rs.)" required />
          <input className={input} name="model_sku" placeholder="Model SKU (optional)" />
          <button className={button}>Add product</button>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 text-stone-500">
            <tr>
              {['SKU', 'Name', 'Category', 'Price', 'Stock', isOwner ? 'Adjust stock' : ''].map(h => (
                <th key={h} className="px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id} className="border-b border-stone-100">
                <td className="px-4 py-2">{p.sku}</td>
                <td className="px-4 py-2">{p.name}</td>
                <td className="px-4 py-2">{p.categories?.name}</td>
                <td className="px-4 py-2">Rs. {Number(p.price).toFixed(2)}</td>
                <td className={`px-4 py-2 ${p.stock <= p.reorder_level ? 'text-amber-700' : ''}`}>
                  {p.stock}{p.stock <= p.reorder_level && ' (low)'}
                </td>
                <td className="px-4 py-2">
                  {isOwner && (
                    <form onSubmit={e => adjust(e, p.id)} className="flex gap-2">
                      <input className={`${input} w-24`} name="change" type="number" step="1" placeholder="+/-" />
                      <button className="text-emerald-800 underline">Save</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!products.length && <p className="p-4 text-sm text-stone-500">No products yet.</p>}
      </div>
    </section>
  )
}