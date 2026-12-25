import { useState } from 'react'
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, CircleDollarSign, ClipboardList, Package, Plus, ReceiptText, ShoppingBag, TrendingUp, TriangleAlert } from 'lucide-react'
import { api, currency, dateLabel, initials, type Business, type Dashboard, type Invoice, type Report } from './api'
import { Button, Empty, Loading, Notice, PageHead, PanelHead, useLoad } from './ui'

export function SalesChart({ points, code }: {points: {date: string; sales: number}[]; code: string}) {
  return <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%">
    <AreaChart data={points} margin={{ top: 12, right: 8, left: -12, bottom: 0 }}>
      <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7777f5" stopOpacity={0.30}/><stop offset="100%" stopColor="#7777f5" stopOpacity={0.02}/></linearGradient></defs>
      <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="4 5"/>
      <XAxis dataKey="date" tickFormatter={v => new Date(v + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short'})} tick={{fill:'var(--muted)', fontSize:11}} axisLine={false} tickLine={false} minTickGap={28} dy={9}/>
      <YAxis tickFormatter={v => new Intl.NumberFormat('en', {notation:'compact', maximumFractionDigits:1}).format(v)} tick={{fill:'var(--muted)', fontSize:11}} axisLine={false} tickLine={false} width={52}/>
      <Tooltip formatter={v => [currency(Number(v), code), 'Sales']} contentStyle={{background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, color:'var(--text)'}} labelStyle={{color:'var(--muted)'}}/>
      <Area type="monotone" dataKey="sales" isAnimationActive={false} stroke="#6263e9" strokeWidth={3} fill="url(#salesFill)" activeDot={{r:5, strokeWidth:3, stroke:'#fff'}}/>
    </AreaChart>
  </ResponsiveContainer></div>
}

export function DashboardPage({business, go, revision, openInvoice}: {business: Business; go: (s: string) => void; revision: number; openInvoice: (id: string) => void}) {
  const [period, setPeriod] = useState(14)
  const dash = useLoad<Dashboard>('/dashboard', revision)
  const invoices = useLoad<Invoice[]>('/invoices?limit=5', revision)
  const alternate = useLoad<Report>(period === 14 ? null : '/reports?days=' + period, revision)
  if (dash.loading && !dash.data) return <Loading/>
  if (dash.error || !dash.data) return <Notice message={dash.error || 'Dashboard unavailable'}/>
  const d = dash.data, fmt = (n: number) => currency(n, business.currency)
  const delta = d.yesterday ? ((d.today - d.yesterday) / d.yesterday * 100) : null
  const metrics = [
    {label:"Today's sales", value:fmt(d.today), icon:CircleDollarSign, tone:'violet', foot:delta === null ? 'Sales today' : Math.abs(delta).toFixed(1) + '% vs yesterday', trend:delta},
    {label:'Monthly revenue', value:fmt(d.month), icon:TrendingUp, tone:'blue', foot:'Current calendar month'},
    {label:'Total invoices', value:d.invoice_count.toLocaleString(), icon:ReceiptText, tone:'amber', foot:'All time'},
    {label:'Total products', value:d.product_count.toLocaleString(), icon:Boxes, tone:'mint', foot:d.low_stock_count + ' low on stock'}
  ]
  const points = period === 14 ? d.series : alternate.data?.series || []
  return <>
    <PageHead title="Business overview" description="Your sales and inventory at a glance." action={<Button icon={Plus} onClick={() => go('Create bill')}>Create invoice</Button>}/>
    <div className="metric-grid">{metrics.map(({label,value,icon:Icon,tone,foot,trend}) => <article className="metric-card" key={label}>
      <div className="metric-top"><span className={'metric-icon ' + tone}><Icon size={21} strokeWidth={1.9}/></span><span className="metric-label">{label}</span></div>
      <div className="metric-value">{value}</div>
      <div className={'metric-foot ' + (trend != null ? (trend >= 0 ? 'positive' : 'negative') : '')}>{trend != null && (trend >= 0 ? <ArrowUpRight size={15}/> : <ArrowDownRight size={15}/>)}{foot}</div>
    </article>)}</div>
    <div className="dashboard-grid">
      <section className="panel chart-panel">
        <PanelHead title="Sales performance" subtitle="Revenue over time" action={<select aria-label="Sales chart period" className="compact-select" value={period} onChange={e => setPeriod(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option></select>}/>
        <div className="chart-total"><strong>{fmt(points.reduce((sum,p) => sum + Number(p.sales), 0))}</strong><span><i/> Sales</span></div>
        {alternate.error && period !== 14 ? <Notice message={alternate.error}/> : <SalesChart points={points} code={business.currency}/>}
      </section>
      <section className="panel stock-panel">
        <PanelHead title="Low stock alerts" subtitle="Products needing attention" action={<span className="alert-count">{d.low_stock_count}</span>}/>
        <div className="stock-list">{d.low_stock.length ? d.low_stock.map((p,i) => <div className="stock-row" key={p.id}>
          <span className={'product-symbol tone-' + i % 4}><Package size={18}/></span>
          <div className="stock-name"><strong>{p.name}</strong><small>{p.sku}</small></div>
          <span className={'stock-pill ' + (p.stock === 0 ? 'out' : '')}>{p.stock} left</span>
        </div>) : <Empty title="Stock levels look good" text="No products are below their threshold."/>}</div>
        <button className="panel-link" onClick={() => go('Inventory')}>View inventory <ArrowRight size={16}/></button>
      </section>
      <section className="panel invoice-panel">
        <PanelHead title="Recent invoices" subtitle="Latest transactions" action={<button className="text-link" onClick={() => go('Invoices')}>View all <ArrowRight size={15}/></button>}/>
        {invoices.error && <Notice message={invoices.error}/>}
        {invoices.loading && !invoices.data ? <Loading/> : invoices.data?.length ? <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          {invoices.data.slice(0,5).map(i => <tr key={i.id}><td><button className="table-link" onClick={() => openInvoice(i.id)}>{i.number}</button><small>{dateLabel(i.created_at, business.timezone)}</small></td><td><span className="customer-cell"><span className="mini-avatar">{initials(i.customer_name)}</span>{i.customer_name}</span></td><td className="amount">{fmt(i.total)}</td><td><span className={'status ' + (i.balance > 0 ? 'pending' : 'paid')}>{i.balance > 0 ? 'Due' : 'Paid'}</span></td></tr>)}
        </tbody></table></div> : <Empty title="No invoices yet" text="Create your first invoice to see it here."/>}
      </section>
      <section className="panel best-panel"><PanelHead title="Best sellers" subtitle="Last 14 days" action={<ShoppingBag size={19} className="muted"/>}/>
        {d.top_products.length ? d.top_products.map((p,i) => <div className="best-row" key={p.name}><span className="rank">{String(i+1).padStart(2,'0')}</span><div><strong>{p.name}</strong><small>{p.quantity} units sold</small></div><b>{fmt(p.sales)}</b></div>) : <Empty title="No sales yet" text="Your best-selling products will appear here."/>}
      </section>
    </div>
  </>
}
