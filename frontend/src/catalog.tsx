import { useState } from 'react'
import { Boxes, Package, Plus, Search, Pencil, SlidersHorizontal, History } from 'lucide-react'
import { api, currency, dateLabel, initials, type Business, type Category, type Customer, type Product, type Movement, type Invoice, type User } from './api'
import { Button, Empty, Field, FormModal, Loading, Modal, Notice, PageHead, useLoad } from './ui'

export function SearchBox({value, onChange, placeholder = 'Search…'}: {value: string; onChange: (v: string) => void; placeholder?: string}) {
  return <div className="search-box"><Search size={18}/><input aria-label={placeholder} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}/></div>
}
const field = (f: FormData, name: string) => String(f.get(name) || '')
export function ProductsPage({business, user}: {business: Business; user: User}) {
  const [rev, setRev] = useState(0), [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Product | 'new' | null>(null), [category, setCategory] = useState(false)
  const products = useLoad<Product[]>('/products', rev), cats = useLoad<Category[]>('/categories', rev)
  const manage = user.role !== 'cashier'
  const rows = (products.data || []).filter(p => [p.name,p.sku,p.barcode || ''].some(x => x.toLowerCase().includes(search.toLowerCase())))
  const p = editing && editing !== 'new' ? editing : null
  return <>
    <PageHead title="Products" description="Manage your catalog, pricing and stock thresholds." action={manage && <div className="actions"><Button variant="secondary" onClick={() => setCategory(true)}>Add category</Button><Button icon={Plus} onClick={() => setEditing('new')}>Add product</Button></div>}/>
    <section className="panel list-panel"><div className="list-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search products, SKU or barcode"/><span className="muted">{rows.length} products</span></div>
      {products.error && <Notice message={products.error}/>}
      {products.loading && !products.data ? <Loading/> : rows.length ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>SKU</th><th>Selling price</th><th>Stock</th><th></th></tr></thead><tbody>{rows.map(p => <tr key={p.id}>
        <td><span className="customer-cell"><span className="product-symbol tone-0">{p.image_url ? <img src={p.image_url} alt="" onError={e => {e.currentTarget.style.display='none'}}/> : <Package size={18}/>}</span><strong>{p.name}</strong></span></td>
        <td>{cats.data?.find(c => c.id === p.category_id)?.name || 'Uncategorized'}</td><td>{p.sku}</td><td className="amount">{currency(p.selling_price,business.currency)}</td>
        <td><span className={'status ' + (p.stock <= p.low_stock ? 'pending' : 'paid')}>{p.stock} units</span></td><td>{manage && <button className="icon-btn" aria-label={'Edit ' + p.name} onClick={() => setEditing(p)}><Pencil size={16}/></button>}</td>
      </tr>)}</tbody></table></div> : <Empty title="No products found" text="Add a product or change your search."/>}
    </section>
    {editing && <FormModal title={p ? 'Edit product' : 'Add product'} close={() => setEditing(null)} save={async f => {
      await api('/products' + (p ? '/' + p.id : ''), p ? 'PUT' : 'POST', {name:field(f,'name'),sku:field(f,'sku'),barcode:field(f,'barcode') || null,category_id:field(f,'category_id') || null,image_url:field(f,'image_url'),purchase_price:Number(f.get('purchase_price')),selling_price:Number(f.get('selling_price')),tax_rate:Number(f.get('tax_rate')),stock:p?.stock ?? Number(f.get('stock')),low_stock:Number(f.get('low_stock'))}); setRev(r => r+1)
    }}><div className="form-grid"><Field label="Product name"><input name="name" defaultValue={p?.name} required maxLength={160}/></Field><Field label="SKU"><input name="sku" defaultValue={p?.sku} required maxLength={80}/></Field>
      <Field label="Barcode"><input name="barcode" defaultValue={p?.barcode || ''}/></Field><Field label="Category"><select name="category_id" defaultValue={p?.category_id || ''}><option value="">Uncategorized</option>{cats.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Purchase price"><input name="purchase_price" type="number" min="0" step=".01" defaultValue={p?.purchase_price ?? 0} required/></Field><Field label="Selling price"><input name="selling_price" type="number" min="0" step=".01" defaultValue={p?.selling_price ?? 0} required/></Field>
      <Field label="Tax rate (%)"><input name="tax_rate" type="number" min="0" max="100" step=".01" defaultValue={p?.tax_rate ?? 0} required/></Field>
      <Field label={p ? 'Current stock' : 'Opening stock'}><input name="stock" type="number" min="0" defaultValue={p?.stock ?? 0} disabled={!!p} required/></Field>
      <Field label="Low-stock threshold"><input name="low_stock" type="number" min="0" defaultValue={p?.low_stock ?? 5} required/></Field><Field label="Image URL"><input name="image_url" type="url" defaultValue={p?.image_url || ''} placeholder="https://…"/></Field></div></FormModal>}
    {category && <FormModal title="Add category" close={() => setCategory(false)} save={async f => {await api('/categories','POST',{name:field(f,'name')}); setRev(r => r+1)}}><Field label="Category name"><input name="name" required maxLength={100}/></Field></FormModal>}
  </>
}

export function InventoryPage({user, business}: {user: User; business: Business}) {
  const [rev,setRev] = useState(0), [adjust,setAdjust] = useState(false)
  const products = useLoad<Product[]>('/products',rev), movements = useLoad<Movement[]>('/inventory',rev)
  return <>
    <PageHead title="Inventory" description="Track stock levels and every inventory movement." action={user.role !== 'cashier' && <Button icon={SlidersHorizontal} onClick={() => setAdjust(true)}>Adjust stock</Button>}/>
    <section className="panel list-panel"><div className="panel-head"><div><h2>Stock levels</h2><p>Current quantities by product</p></div><Boxes size={20} className="muted"/></div>
      {products.error && <Notice message={products.error}/>}
      {products.loading && !products.data ? <Loading/> : products.data?.length ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>SKU</th><th>On hand</th><th>Threshold</th><th>Value at cost</th></tr></thead><tbody>{products.data.map(p => <tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.sku}</td><td><span className={'status ' + (p.stock <= p.low_stock ? 'pending' : 'paid')}>{p.stock}</span></td><td>{p.low_stock}</td><td>{currency(p.stock*p.purchase_price,business.currency)}</td></tr>)}</tbody></table></div> : <Empty title="No stock yet" text="Add products to start tracking inventory."/>}
    </section>
    <section className="panel list-panel spaced"><div className="panel-head"><div><h2>Stock movement</h2><p>Latest 500 entries</p></div><History size={20} className="muted"/></div>
      {movements.error && <Notice message={movements.error}/>}
      {movements.data?.length ? <div className="table-scroll"><table><thead><tr><th>Product</th><th>Reason</th><th>Change</th><th>Date</th></tr></thead><tbody>{movements.data.map(m => <tr key={m.id}><td>{products.data?.find(p => p.id === m.product_id)?.name || 'Product'}</td><td>{m.reason}</td><td className={m.quantity > 0 ? 'positive' : 'negative'}>{m.quantity > 0 ? '+' : ''}{m.quantity}</td><td>{dateLabel(m.created_at,business.timezone)}</td></tr>)}</tbody></table></div> : <Empty title="No movements yet"/>}
    </section>
    {adjust && <FormModal title="Adjust stock" subtitle="Use a positive quantity to add stock or a negative quantity to remove it." close={() => setAdjust(false)} save={async f => {
      await api('/inventory','POST',{product_id:field(f,'product_id'),quantity:Number(f.get('quantity')),reason:field(f,'reason')}); setRev(r => r+1)
    }}><Field label="Product"><select name="product_id" required><option value="">Select product</option>{products.data?.map(p => <option key={p.id} value={p.id}>{p.name} · {p.stock} on hand</option>)}</select></Field>
      <Field label="Quantity change"><input name="quantity" type="number" required/></Field><Field label="Reason"><input name="reason" required maxLength={100}/></Field></FormModal>}
  </>
}

export function CustomersPage({business}: {business: Business}) {
  const [rev,setRev] = useState(0), [search,setSearch] = useState(''), [edit,setEdit] = useState<Customer|'new'|null>(null), [history,setHistory] = useState<Customer|null>(null), [historyOffset,setHistoryOffset] = useState(0)
  const customers = useLoad<Customer[]>('/customers',rev), invoices = useLoad<Invoice[]>(history ? '/customers/' + history.id + '/invoices?limit=50&offset=' + historyOffset : null,rev)
  const c = edit && edit !== 'new' ? edit : null
  const rows = customers.data?.filter(c => (c.name + c.phone + c.email).toLowerCase().includes(search.toLowerCase())) || []
  return <>
    <PageHead title="Customers" description="Manage customer profiles and outstanding balances." action={<Button icon={Plus} onClick={() => setEdit('new')}>Add customer</Button>}/>
    <section className="panel list-panel"><div className="list-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search customers"/><span className="muted">{rows.length} customers</span></div>
      {customers.error && <Notice message={customers.error}/>}
      {customers.loading && !customers.data ? <Loading/> : rows.length ? <div className="table-scroll"><table><thead><tr><th>Customer</th><th>Phone</th><th>Outstanding</th><th>Actions</th></tr></thead><tbody>{rows.map(c => <tr key={c.id}><td><span className="customer-cell"><span className="mini-avatar">{initials(c.name)}</span><strong>{c.name}</strong></span></td><td>{c.phone || '—'}</td><td>{currency(c.outstanding,business.currency)}</td><td><div className="actions"><button className="text-link" onClick={() => {setHistoryOffset(0); setHistory(c)}}>History</button><button className="icon-btn" aria-label={'Edit ' + c.name} onClick={() => setEdit(c)}><Pencil size={16}/></button></div></td></tr>)}</tbody></table></div> : <Empty title="No customers found"/>}
    </section>
    {edit && <FormModal title={c ? 'Edit customer' : 'Add customer'} close={() => setEdit(null)} save={async f => {
      await api('/customers' + (c ? '/' + c.id : ''),c ? 'PUT' : 'POST',{name:field(f,'name'),phone:field(f,'phone'),email:field(f,'email'),address:field(f,'address')}); setRev(r => r+1)
    }}><Field label="Name"><input name="name" defaultValue={c?.name} required/></Field><div className="form-grid"><Field label="Phone"><input name="phone" defaultValue={c?.phone}/></Field><Field label="Email"><input name="email" type="email" defaultValue={c?.email}/></Field></div><Field label="Address"><textarea name="address" defaultValue={c?.address}/></Field></FormModal>}
    {history && <Modal title="Purchase history" subtitle={history.name} onClose={() => setHistory(null)}><div className="modal-body">{invoices.error && <Notice message={invoices.error}/>}
      {invoices.loading ? <Loading/> : invoices.data?.filter(i => i.customer_id === history.id).length ? invoices.data.filter(i => i.customer_id === history.id).map(i => <div className="best-row" key={i.id}><strong>{i.number}</strong><span>{dateLabel(i.created_at,business.timezone)}</span><b>{currency(i.total,business.currency)}</b></div>) : <Empty title="No purchases yet"/>}
      <div className="pagination"><Button variant="secondary" disabled={!historyOffset || invoices.loading} onClick={() => setHistoryOffset(Math.max(0,historyOffset-50))}>Previous</Button><span>Page {Math.floor(historyOffset/50)+1}</span><Button variant="secondary" disabled={(invoices.data?.length || 0) < 50 || invoices.loading} onClick={() => setHistoryOffset(historyOffset+50)}>Next</Button></div>
      </div></Modal>}
  </>
}
