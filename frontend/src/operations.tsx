import { useState } from 'react'
import { Download, Plus, Settings2, UserPlus, Pencil } from 'lucide-react'
import { api, currency, dateLabel, type Business, type Invoice, type Payment, type Report, type User } from './api'
import { Button, Empty, ExportLink, Field, FormModal, Loading, Notice, PageHead, PanelHead, useLoad } from './ui'
import { MethodSelect } from './billing'
import { SalesChart } from './dashboard'
import { SearchBox } from './catalog'

export function InvoicesPage({business, open}: {business: Business; open: (id: string) => void}) {
  const [search,setSearch] = useState(''), [status,setStatus] = useState('all'), [offset,setOffset] = useState(0)
  const params = new URLSearchParams({q:search, status, offset:String(offset), limit:'50'})
  const inv = useLoad<Invoice[]>('/invoices?' + params.toString())
  const rows = inv.data || []
  return <><PageHead title="Invoices" description="Review, download and manage your sales invoices."/>
    <section className="panel list-panel"><div className="list-toolbar"><SearchBox value={search} onChange={v => {setSearch(v); setOffset(0)}} placeholder="Search invoice or customer"/><select className="compact-select" value={status} onChange={e => {setStatus(e.target.value); setOffset(0)}}><option value="all">All statuses</option><option value="paid">Paid</option><option value="due">Outstanding</option></select></div>
      {inv.error && <Notice message={inv.error}/>}
      {inv.loading && !inv.data ? <Loading/> : rows.length ? <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Total</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>{rows.map(i => <tr key={i.id}><td><button className="table-link" onClick={() => open(i.id)}>{i.number}</button></td><td>{i.customer_name}</td><td>{dateLabel(i.created_at,business.timezone)}</td><td className="amount">{currency(i.total,business.currency)}</td><td>{currency(i.balance,business.currency)}</td><td><span className={'status ' + (i.balance ? 'pending' : 'paid')}>{i.balance ? 'Due' : 'Paid'}</span></td></tr>)}</tbody></table></div> : <Empty title="No matching invoices"/>}
      <div className="pagination"><Button variant="secondary" disabled={offset === 0 || inv.loading} onClick={() => setOffset(Math.max(0,offset-50))}>Previous</Button><span>Page {Math.floor(offset/50)+1}</span><Button variant="secondary" disabled={rows.length < 50 || inv.loading} onClick={() => setOffset(offset+50)}>Next</Button></div>
    </section></>
}
export function PaymentsPage({business}: {business: Business}) {
  const [rev,setRev] = useState(0), [add,setAdd] = useState(false)
  const payments = useLoad<Payment[]>('/payments',rev), invoices = useLoad<Invoice[]>('/invoices?status=due',rev)
  const due = invoices.data?.filter(i => i.balance > 0) || []
  const [selected,setSelected] = useState('')
  return <><PageHead title="Payments" description="Track received payments, refunds and outstanding invoices." action={<Button icon={Plus} disabled={!due.length} onClick={() => {setSelected(''); setAdd(true)}}>Record payment</Button>}/>
    <section className="panel list-panel"><PanelHead title="Payment activity" subtitle="Latest payment and refund records"/>
      {payments.error && <Notice message={payments.error}/>}
      {payments.loading && !payments.data ? <Loading/> : payments.data?.length ? <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Method</th><th>Type</th><th>Amount</th><th>Date</th></tr></thead><tbody>{payments.data.map(p => <tr key={p.id}><td>{p.invoice_number}</td><td className="capitalize">{p.method}</td><td><span className={'status ' + (p.kind === 'refund' ? 'pending' : 'paid')}>{p.kind}</span></td><td>{currency(p.amount,business.currency)}</td><td>{dateLabel(p.created_at,business.timezone)}</td></tr>)}</tbody></table></div> : <Empty title="No payments recorded"/>}
    </section>
    {add && <FormModal title="Record payment" close={() => setAdd(false)} save={async f => {
      await api('/payments','POST',{invoice_id:selected,amount:Number(f.get('amount')),method:f.get('method')}); setRev(r => r+1)
    }}><Field label="Outstanding invoice"><select value={selected} onChange={e => setSelected(e.target.value)} required><option value="">Select invoice</option>{due.map(i => <option key={i.id} value={i.id}>{i.number} · {currency(i.balance,business.currency)}</option>)}</select></Field>
      <Field label="Amount"><input name="amount" type="number" min=".01" step=".01" max={due.find(i => i.id === selected)?.balance} required/></Field><Field label="Method"><MethodSelect/></Field></FormModal>}
  </>
}
export function ReportsPage({business}: {business: Business}) {
  const [days,setDays] = useState(7)
  const report = useLoad<Report>('/reports?days=' + days)
  const d = report.data, fmt = (n: number) => currency(n,business.currency)
  return <><PageHead title="Reports" description="Explore sales, product performance and payment summaries." action={<select className="compact-select" value={days} onChange={e => setDays(Number(e.target.value))}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select>}/>
    {report.error && <Notice message={report.error}/>}{report.loading ? <Loading/> : d && <>
      <div className="metric-grid three">{[{label:'Gross sales',value:fmt(d.revenue)},{label:'Invoices',value:d.invoice_count},{label:'Returns',value:fmt(d.returns)}].map(m => <div className="metric-card" key={m.label}><span className="metric-label">{m.label}</span><div className="metric-value">{m.value}</div></div>)}</div>
      <section className="panel padded"><PanelHead title="Sales trend" action={<ExportLink href={'/api/reports/export?kind=sales&days=' + days}>Sales CSV</ExportLink>}/><SalesChart points={d.series} code={business.currency}/></section>
      <div className="two-col spaced"><section className="panel padded"><PanelHead title="Product sales" subtitle="Top 10 products" action={<ExportLink href={'/api/reports/export?kind=products&days=' + days}>CSV</ExportLink>}/>
        {d.top_products.length ? d.top_products.map(p => <div className="best-row" key={p.name}><div><strong>{p.name}</strong><small>{p.quantity} units</small></div><b>{fmt(p.sales)}</b></div>) : <Empty title="No product sales"/>}</section>
        <section className="panel padded"><PanelHead title="Payment summary" action={<ExportLink href={'/api/reports/export?kind=payments&days=' + days}>CSV</ExportLink>}/>
          {d.payments.length ? d.payments.map((p,i) => <div className="best-row" key={i}><strong className="capitalize">{p.method} · {p.kind}</strong><b>{fmt(p.amount)}</b></div>) : <Empty title="No payments"/>}
        </section></div>
      <section className="panel padded spaced"><PanelHead title="Inventory report" subtitle="Current stock and valuation" action={<ExportLink href={'/api/reports/export?kind=inventory&days=' + days}>Inventory CSV</ExportLink>}/></section>
    </>}
  </>
}
export function SettingsPage({business, user, updated}: {business: Business; user: User; updated: () => void}) {
  const [edit,setEdit] = useState(false)
  return <><PageHead title="Business settings" description="Manage your business identity and regional preferences." action={user.role === 'owner' && <Button icon={Settings2} onClick={() => setEdit(true)}>Edit settings</Button>}/>
    <section className="panel padded"><PanelHead title="Business profile" subtitle="These details appear on your invoices."/><div className="settings-grid">
      {[['Business name',business.name],['Currency',business.currency],['Time zone',business.timezone],['Invoice prefix',business.invoice_prefix],['Address',business.address || 'Not set']].map(([k,v]) => <div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div></section>
    {edit && <FormModal title="Edit business settings" close={() => setEdit(false)} save={async f => {
      await api('/settings','PUT',Object.fromEntries(f)); updated()
    }}><Field label="Business name"><input name="name" defaultValue={business.name} required/></Field><Field label="Address"><textarea name="address" defaultValue={business.address}/></Field>
      <div className="form-grid"><Field label="Currency code"><input name="currency" defaultValue={business.currency} pattern="[A-Z]{3}" required/></Field><Field label="Time zone"><input name="timezone" defaultValue={business.timezone} required/></Field></div>
      <Field label="Invoice prefix"><input name="invoice_prefix" defaultValue={business.invoice_prefix} pattern="[A-Z0-9]{1,12}" required/></Field></FormModal>}
  </>
}
export function UsersPage({user}: {user: User}) {
  const [rev,setRev] = useState(0), [edit,setEdit] = useState<User|'new'|null>(null)
  const users = useLoad<User[]>('/users',rev)
  const u = edit && edit !== 'new' ? edit : null
  return <><PageHead title="Team members" description="Manage access for your business team." action={<Button icon={UserPlus} onClick={() => setEdit('new')}>Add member</Button>}/>
    <section className="panel list-panel"><PanelHead title="Team directory"/>{users.error && <Notice message={users.error}/>}
      {users.loading && !users.data ? <Loading/> : <div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>{users.data?.map(x => <tr key={x.id}><td><strong>{x.name}</strong></td><td>{x.email}</td><td className="capitalize">{x.role}</td><td><span className={'status ' + (x.active ? 'paid' : 'pending')}>{x.active ? 'Active' : 'Disabled'}</span></td><td>{x.role !== 'owner' && x.id !== user.id && (user.role === 'owner' || x.role === 'cashier') && <button className="icon-btn" aria-label={'Edit ' + x.name} onClick={() => setEdit(x)}><Pencil size={16}/></button>}</td></tr>)}</tbody></table></div>}
    </section>
    {edit && <FormModal title={u ? 'Edit team member' : 'Add team member'} close={() => setEdit(null)} save={async f => {
      if (u) await api('/users/' + u.id,'PUT',{role:f.get('role'),active:f.get('active') === 'true'})
      else await api('/users','POST',Object.fromEntries(f))
      setRev(r => r+1)
    }}>{!u && <><Field label="Name"><input name="name" required/></Field><Field label="Email"><input name="email" type="email" required/></Field><Field label="Temporary password"><input name="password" type="password" minLength={10} required/></Field></>}
      <Field label="Role"><select name="role" defaultValue={u?.role || 'cashier'}><option value="cashier">Cashier</option>{user.role === 'owner' && <option value="admin">Admin</option>}</select></Field>
      {u && <Field label="Status"><select name="active" defaultValue={String(u.active)}><option value="true">Active</option><option value="false">Disabled</option></select></Field>}
    </FormModal>}
  </>
}
