import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Barcode, Minus, Plus, Search, ShoppingCart, Trash2, ReceiptText, Printer, RotateCcw } from 'lucide-react'
import { api, currency, dateLabel, type Business, type Customer, type Product, type Invoice, type Method, type User } from './api'
import { Button, Empty, Field, FormModal, Loading, Modal, Notice, PageHead, useLoad } from './ui'

export function MethodSelect({value, onChange}: {value?: Method; onChange?: (m: Method) => void}) {
  return <select name="method" value={value} defaultValue={value ? undefined : 'cash'} onChange={e => onChange?.(e.target.value as Method)}>
    <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank transfer</option>
  </select>
}
export function BillingPage({business, completed}: {business: Business; completed: (id: string) => void}) {
  const products = useLoad<Product[]>('/products')
  const customers = useLoad<Customer[]>('/customers')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Record<string,number>>({})
  const [customer, setCustomer] = useState('')
  const [discount, setDiscount] = useState('0')
  const [method, setMethod] = useState<Method>('cash')
  const [partial, setPartial] = useState(false)
  const [paid, setPaid] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const key = useRef(crypto.randomUUID())
  const fmt = (n: number) => currency(n, business.currency)
  const change = () => { key.current = crypto.randomUUID(); setError('') }
  const chosen = useMemo(() => (products.data || []).filter(p => cart[p.id]), [products.data, cart])
  const subtotal = chosen.reduce((sum,p) => sum + p.selling_price * cart[p.id], 0)
  const disc = Number(discount) || 0
  const tax = chosen.reduce((sum,p) => sum + Math.round((p.selling_price * cart[p.id] * (subtotal ? Math.max(0, 1-disc/subtotal) : 0) * p.tax_rate / 100 + Number.EPSILON)*100)/100, 0)
  const total = Math.max(0, subtotal - disc + tax)
  const found = (products.data || []).filter(p => [p.name,p.sku,p.barcode || ''].some(v => v.toLowerCase().includes(query.toLowerCase()))).slice(0,12)
  function quantity(p: Product, qty: number) {
    if (qty > p.stock) { setError('Only ' + p.stock + ' units available for ' + p.name); return }
    change(); setCart(old => { const next = {...old}; if (qty <= 0) delete next[p.id]; else next[p.id] = qty; return next })
  }
  function scan(e: FormEvent) {
    e.preventDefault()
    const exact = products.data?.find(p => p.barcode === query.trim() || p.sku.toLowerCase() === query.trim().toLowerCase())
    if (exact) { quantity(exact, (cart[exact.id] || 0)+1); setQuery('') }
    else if (found.length === 1) { quantity(found[0], (cart[found[0].id] || 0)+1); setQuery('') }
    else setError('No exact barcode or SKU match. Select a product from the list.')
  }
  async function submit() {
    if (!chosen.length || disc < 0 || disc > subtotal || (partial && (Number(paid) < 0 || Number(paid) > total))) { setError('Check the cart, discount and payment amount.'); return }
    setBusy(true); setError('')
    try {
      const inv = await api<Invoice>('/invoices','POST',{lines:chosen.map(p => ({product_id:p.id, quantity:cart[p.id]})), customer_id:customer || null, discount:disc, payment_method:method, paid:partial ? Number(paid) : null, request_key:key.current})
      completed(inv.id)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <>
    <PageHead title="Create bill" description="Add products and complete a new sale."/>
    {(products.error || customers.error) && <Notice message={products.error || customers.error}/>}
    <div className="billing-grid">
      <section className="panel padded"><div className="section-title"><Barcode size={20}/><h2>Find products</h2></div>
        <form className="search-box" onSubmit={scan}><Search size={19}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, SKU or scan barcode" autoFocus/><button type="submit" className="text-link">Add</button></form>
        {products.loading && !products.data ? <Loading/> : found.length ? <div className="product-picker">{found.map(p => <button className="picker-row" key={p.id} disabled={!p.stock} onClick={() => quantity(p,(cart[p.id] || 0)+1)}>
          <span className="product-symbol tone-0"><ReceiptText size={18}/></span><span className="grow"><strong>{p.name}</strong><small>{p.sku} · {p.stock} in stock</small></span><b>{fmt(p.selling_price)}</b><Plus size={17}/>
        </button>)}</div> : <Empty title="No matching products"/>}
      </section>
      <section className="panel padded"><div className="section-title"><ShoppingCart size={20}/><h2>Current cart</h2><span className="count-chip">{Object.values(cart).reduce((a,b) => a+b,0)} items</span></div>
        <Field label="Customer"><select value={customer} onChange={e => {change(); setCustomer(e.target.value)}}><option value="">Walk-in customer</option>{customers.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <div className="cart-lines">{chosen.length ? chosen.map(p => <div className="cart-row" key={p.id}><div className="grow"><strong>{p.name}</strong><small>{fmt(p.selling_price)} each</small></div>
          <div className="stepper"><button aria-label="Decrease quantity" onClick={() => quantity(p,cart[p.id]-1)}><Minus size={14}/></button><span>{cart[p.id]}</span><button aria-label="Increase quantity" onClick={() => quantity(p,cart[p.id]+1)}><Plus size={14}/></button></div>
          <button className="icon-btn" aria-label="Remove product" onClick={() => quantity(p,0)}><Trash2 size={16}/></button></div>) : <Empty title="Your cart is empty" text="Select a product to add it to the bill."/>}</div>
        <div className="form-grid"><Field label="Discount amount"><input type="number" min="0" step="0.01" value={discount} onChange={e => {change(); setDiscount(e.target.value)}}/></Field>
          <Field label="Payment method"><MethodSelect value={method} onChange={m => {change(); setMethod(m)}}/></Field></div>
        <label className="check-label"><input type="checkbox" checked={partial} onChange={e => {change(); setPartial(e.target.checked)}}/> Record a partial payment</label>
        {partial && <Field label="Amount received"><input type="number" min="0" step="0.01" value={paid} onChange={e => {change(); setPaid(e.target.value)}}/></Field>}
        <div className="totals"><div><span>Subtotal</span><b>{fmt(subtotal)}</b></div><div><span>Discount</span><b>− {fmt(disc)}</b></div><div><span>Estimated tax</span><b>{fmt(tax)}</b></div><div className="grand-total"><span>Payable</span><b>{fmt(total)}</b></div></div>
        {error && <Notice message={error}/>}<Button icon={ReceiptText} disabled={busy || !chosen.length} onClick={submit}>{busy ? 'Generating…' : 'Generate invoice'}</Button>
      </section>
    </div>
  </>
}

export function InvoiceDialog({id, business, user, close, changed}: {id: string; business: Business; user: User; close: () => void; changed: () => void}) {
  const [revision, setRevision] = useState(0)
  const inv = useLoad<Invoice>('/invoices/' + id, revision)
  const [returning, setReturning] = useState(false)
  const [paying, setPaying] = useState(false)
  const fmt = (n: number) => currency(n, business.currency)
  if (returning && inv.data) return <FormModal title="Return items" subtitle={inv.data.number} close={() => setReturning(false)} save={async f => {
    const lines = (inv.data?.items || []).map(i => ({invoice_item_id:i.id,quantity:Number(f.get(i.id))})).filter(i => i.quantity > 0)
    if (!lines.length) throw new Error('Enter at least one return quantity.')
    await api('/invoices/' + id + '/returns','POST',{lines,method:f.get('method')}); setRevision(r => r+1); changed()
  }}>{inv.data.items?.filter(i => i.quantity > i.returned).map(i => <Field key={i.id} label={i.product_name + ' · ' + (i.quantity-i.returned) + ' available'}><input name={i.id} type="number" min="0" max={i.quantity-i.returned} defaultValue="0" required/></Field>)}<Field label="Refund method"><MethodSelect/></Field></FormModal>
  if (paying && inv.data) return <FormModal title="Record payment" subtitle={inv.data.number} close={() => setPaying(false)} save={async f => {
    await api('/payments','POST',{invoice_id:id,amount:Number(f.get('amount')),method:f.get('method')}); setRevision(r => r+1); changed()
  }}><Field label="Amount"><input name="amount" type="number" step="0.01" min="0.01" max={inv.data.balance} defaultValue={inv.data.balance} required/></Field><Field label="Method"><MethodSelect/></Field></FormModal>
  return <Modal title="Invoice details" onClose={close} wide>
    {inv.loading && !inv.data ? <Loading/> : inv.error ? <Notice message={inv.error}/> : inv.data && <>
      <div className="invoice-print modal-body"><div className="invoice-brand"><div><h2>{business.name}</h2><p>{business.address}</p></div><span className={'status ' + (inv.data.balance ? 'pending' : 'paid')}>{inv.data.balance ? 'Due' : 'Paid'}</span></div>
        <div className="invoice-meta"><div><small>Invoice</small><strong>{inv.data.number}</strong></div><div><small>Customer</small><strong>{inv.data.customer_name}</strong></div><div><small>Date</small><strong>{dateLabel(inv.data.created_at,business.timezone)}</strong></div></div>
        <div className="table-scroll"><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Tax</th><th>Amount</th></tr></thead><tbody>{inv.data.items?.map(i => <tr key={i.id}><td>{i.product_name}{i.returned > 0 && <small>{i.returned} returned</small>}</td><td>{i.quantity}</td><td>{fmt(i.unit_price)}</td><td>{i.tax_rate}%</td><td>{fmt(i.net+i.tax)}</td></tr>)}</tbody></table></div>
        <div className="totals"><div><span>Subtotal</span><b>{fmt(inv.data.subtotal)}</b></div><div><span>Discount</span><b>{fmt(inv.data.discount)}</b></div><div><span>Tax</span><b>{fmt(inv.data.tax)}</b></div><div className="grand-total"><span>Total</span><b>{fmt(inv.data.total)}</b></div><div><span>Outstanding</span><b>{fmt(inv.data.balance)}</b></div></div>
      </div>
      <div className="modal-actions wrap">{user.role !== 'cashier' && <Button variant="secondary" icon={RotateCcw} onClick={() => setReturning(true)}>Return</Button>}
        {inv.data.balance > 0 && <Button variant="secondary" onClick={() => setPaying(true)}>Record payment</Button>}
        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
        <a className="btn btn-primary" href={'/api/invoices/' + id + '/pdf'} download>Download PDF</a></div>
    </>}
  </Modal>
}
