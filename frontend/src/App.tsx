import { useEffect, useState, type FormEvent } from 'react'
import { LayoutDashboard, ShoppingCart, ReceiptText, Package, Boxes, Users, Wallet, ChartNoAxesCombined, Settings2, UserRoundCog, Sun, Moon, ChevronDown, ChevronRight, Menu, X, LogOut, Wifi, WifiOff, ArrowRight, ShieldCheck, Sparkles, BarChart3, CheckCircle2, type LucideIcon } from 'lucide-react'
import { api, initials, type Session } from './api'
import { Button, Field, Loading, Modal, Notice } from './ui'
import { DashboardPage } from './dashboard'
import { BillingPage, InvoiceDialog } from './billing'
import { ProductsPage, InventoryPage, CustomersPage } from './catalog'
import { InvoicesPage, PaymentsPage, ReportsPage, SettingsPage, UsersPage } from './operations'

type Page = 'Overview'|'Create bill'|'Invoices'|'Products'|'Inventory'|'Customers'|'Payments'|'Reports'|'Business settings'|'Team members'
const groups: {label: string; items: [Page, LucideIcon][]}[] = [
  {label:'Workspace',items:[['Overview',LayoutDashboard],['Create bill',ShoppingCart],['Invoices',ReceiptText],['Products',Package],['Inventory',Boxes],['Customers',Users],['Payments',Wallet],['Reports',ChartNoAxesCombined]]},
  {label:'Settings',items:[['Business settings',Settings2],['Team members',UserRoundCog]]}
]
const valid = groups.flatMap(g => g.items.map(i => i[0]))
function readPage(): Page {
  const value = decodeURIComponent(location.hash.slice(1)) as Page
  return valid.includes(value) ? value : 'Overview'
}
export function BrandMark({size = 38}: {size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#6665ef"/><path d="M12 14h15v5H17v10h15v5H12z" fill="white"/><path d="M21 21h15v5H21z" fill="#c8c7ff"/></svg>
}
function Brand() { return <div className="brand"><BrandMark/><div><strong>Ledgerlane</strong><small>Billing workspace</small></div></div> }
function Auth({onSession}: {onSession: (s: Session) => void}) {
  const reset = new URLSearchParams(location.search).get('reset')
  const [mode,setMode] = useState<'login'|'register'|'recovery'|'reset'|null>(reset ? 'reset' : null)
  const [error,setError] = useState(''), [message,setMessage] = useState(''), [busy,setBusy] = useState(false)
  function open(m: typeof mode) { setError(''); setMessage(''); setMode(m) }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('')
    const data = Object.fromEntries(new FormData(e.currentTarget))
    try {
      if (mode === 'recovery') { await api('/recovery','POST',data); setMessage('If the account exists, a reset link has been sent.') }
      else if (mode === 'reset') { await api('/reset','POST',{...data,token:reset}); history.replaceState(null,'',location.pathname); open('login'); setMessage('Password updated. You can now sign in.') }
      else { const s = await api<Session>('/' + mode,'POST',data); onSession(s) }
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="landing"><header className="landing-header"><Brand/><div className="actions"><Button variant="ghost" onClick={() => open('login')}>Sign in</Button><Button onClick={() => open('register')}>Get started <ArrowRight size={16}/></Button></div></header>
    <main className="landing-main"><div className="landing-copy"><span className="eyebrow"><Sparkles size={15}/> BILLING & INVENTORY</span>
      <h1>Every sale, stock level and payment in one workspace.</h1>
      <p>Manage your shop with fast billing, live inventory and clear business reports across all your devices.</p>
      <div className="actions"><Button icon={ArrowRight} onClick={() => open('register')}>Create your workspace</Button><Button variant="secondary" onClick={() => open('login')}>Sign in</Button></div>
      <div className="landing-assurance"><ShieldCheck size={18}/> Separate workspaces for every business</div>
    </div>
    <div className="landing-preview" aria-label="Illustration of the business dashboard"><div className="preview-window"><div className="preview-bar"><i/><i/><i/><span>Business overview</span></div>
      <div className="preview-content"><div className="preview-heading">Sales overview <BarChart3 size={20}/></div><div className="preview-cards"><div><small>Today's sales</small><b>₹ 24,850</b></div><div><small>Invoices</small><b>128</b></div></div>
        <svg viewBox="0 0 400 150" className="preview-chart" preserveAspectRatio="none"><defs><linearGradient id="previewFill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#7674ef" stopOpacity=".35"/><stop offset="1" stopColor="#7674ef" stopOpacity=".02"/></linearGradient></defs>
          <path d="M0 115 H400 M0 75 H400 M0 35 H400" stroke="#e5e7f2" strokeDasharray="4 5"/><path d="M0 125 C30 120 35 75 70 87 S110 110 145 72 S190 85 220 56 S260 68 290 41 S335 53 365 25 S390 30 400 15 L400 150 L0 150Z" fill="url(#previewFill)"/><path d="M0 125 C30 120 35 75 70 87 S110 110 145 72 S190 85 220 56 S260 68 290 41 S335 53 365 25 S390 30 400 15" stroke="#6665ef" fill="none" strokeWidth="3"/></svg>
        <div className="preview-foot"><CheckCircle2 size={16}/> Sales recorded</div></div></div></div></main>
    {mode && <Modal title={mode === 'register' ? 'Create a workspace' : mode === 'login' ? 'Sign in' : mode === 'recovery' ? 'Recover your account' : 'Set a new password'} subtitle={mode === 'register' ? 'Set up your business account.' : 'Access your Ledgerlane workspace.'} onClose={() => open(null)}>
      <form onSubmit={submit}><div className="modal-body">
        {mode === 'register' && <><Field label="Business name"><input name="business" required/></Field><Field label="Your name"><input name="name" required/></Field></>}
        {mode !== 'reset' && <Field label="Email address"><input name="email" type="email" autoComplete="email" required/></Field>}
        {mode !== 'recovery' && <Field label="Password"><input name="password" type="password" minLength={mode === 'login' ? 1 : 10} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required/></Field>}
        {error && <Notice message={error}/ >}{message && <div className="success-note">{message}</div>}
        {mode === 'login' && <button type="button" className="text-link" onClick={() => open('recovery')}>Forgot password?</button>}
        {mode === 'login' || mode === 'register' ? <button type="button" className="text-link" onClick={() => open(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Already have an account? Sign in'}</button> : null}
      </div><div className="modal-actions"><Button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create workspace' : mode === 'login' ? 'Sign in' : mode === 'recovery' ? 'Send reset link' : 'Update password'}</Button></div></form>
    </Modal>}
  </div>
}
function App() {
  const [session,setSession] = useState<Session|null>(null), [starting,setStarting] = useState(true)
  const [page,setPage] = useState<Page>(readPage), [invoice,setInvoice] = useState<string|null>(null)
  const [revision,setRevision] = useState(0), [drawer,setDrawer] = useState(false), [profile,setProfile] = useState(false)
  const [online,setOnline] = useState(navigator.onLine)
  const [dark,setDark] = useState(() => localStorage.getItem('ledger-theme') === 'dark')
  useEffect(() => { api<Session>('/me').then(setSession).catch(() => {}).finally(() => setStarting(false)) }, [])
  useEffect(() => {
    const hash = () => {setPage(readPage()); setDrawer(false); setProfile(false)}
    const net = () => setOnline(navigator.onLine)
    window.addEventListener('hashchange',hash); window.addEventListener('online',net); window.addEventListener('offline',net)
    return () => {window.removeEventListener('hashchange',hash); window.removeEventListener('online',net); window.removeEventListener('offline',net)}
  }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark',dark); localStorage.setItem('ledger-theme',dark ? 'dark' : 'light') }, [dark])
  function go(name: string) { location.hash = encodeURIComponent(name); setPage(name as Page); setDrawer(false); setProfile(false); window.scrollTo(0,0) }
  function changed() { setRevision(r => r+1) }
  function refresh() { api<Session>('/me').then(setSession).catch(() => {}); changed() }
  async function logout() { try { await api('/logout','POST'); setSession(null); setInvoice(null); setProfile(false); location.hash = '' } catch { setOnline(false) } }
  if (starting) return <Loading/>
  if (!session) return <Auth onSession={s => {setSession(s); go('Overview')}}/>
  const {business,user} = session
  const currentPage = (page === 'Team members' && user.role === 'cashier') ? 'Overview' : page
  const nav = <><Brand/><div className="workspace-label"><span className="workspace-icon"><Boxes size={18}/></span><div><small>Business workspace</small><strong>{business.name}</strong></div></div>
    <nav className="side-nav">{groups.map(g => <div className="nav-group" key={g.label}><div className="nav-label">{g.label}</div>{g.items.filter(([name]) => name !== 'Team members' || user.role !== 'cashier').map(([name,Icon]) => <button key={name} className={'nav-item ' + (currentPage === name ? 'active' : '')} onClick={() => go(name)}><Icon size={19} strokeWidth={1.8}/><span>{name}</span></button>)}</div>)}</nav>
    <div className="side-user"><span className="avatar">{initials(user.name)}</span><div><strong>{user.name}</strong><small className="capitalize">{user.role}</small></div><button aria-label="Sign out" onClick={logout}><LogOut size={18}/></button></div></>
  return <div className="app-shell"><aside className="sidebar">{nav}</aside>{drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)}><aside className="sidebar drawer" onClick={e => e.stopPropagation()}><button className="drawer-close" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={20}/></button>{nav}</aside></div>}
    <div className="main-shell"><header className="topbar"><div className="breadcrumbs"><button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={22}/></button><span className="crumb-parent">Workspace</span><ChevronRight size={15}/><strong>{currentPage}</strong></div>
      <div className="top-actions"><span className={'online-pill ' + (!online ? 'offline' : '')}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>} {online ? 'Online' : 'Offline'}</span>
        <button className="icon-btn theme-btn" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19}/> : <Moon size={19}/>}</button>
        <div className="profile-wrap"><button className="profile-button" onClick={() => setProfile(!profile)} aria-expanded={profile}><span className="avatar small">{initials(user.name)}</span><span className="profile-name">{user.name}</span><ChevronDown size={15}/></button>
          {profile && <div className="profile-menu"><strong>{user.name}</strong><small>{user.email}</small><button onClick={logout}><LogOut size={16}/> Sign out</button></div>}</div>
      </div></header>
      {!online && <div className="offline-banner">You are offline. Billing requires an internet connection.</div>}
      <main className="content" key={currentPage}>
        {currentPage === 'Overview' && <DashboardPage business={business} go={go} revision={revision} openInvoice={setInvoice}/>}
        {currentPage === 'Create bill' && <BillingPage business={business} completed={id => {changed(); setInvoice(id)}}/>}
        {currentPage === 'Invoices' && <InvoicesPage business={business} open={setInvoice}/>}
        {currentPage === 'Products' && <ProductsPage business={business} user={user}/>}
        {currentPage === 'Inventory' && <InventoryPage business={business} user={user}/>}
        {currentPage === 'Customers' && <CustomersPage business={business}/>}
        {currentPage === 'Payments' && <PaymentsPage business={business}/>}
        {currentPage === 'Reports' && <ReportsPage business={business}/>}
        {currentPage === 'Business settings' && <SettingsPage business={business} user={user} updated={refresh}/>}
        {currentPage === 'Team members' && <UsersPage user={user}/>}
      </main>
    </div>
    <nav className="bottom-nav">{([['Overview',LayoutDashboard],['Create bill',ShoppingCart],['Invoices',ReceiptText],['Products',Package]] as [Page,LucideIcon][]).map(([name,Icon]) => <button className={currentPage === name ? 'active' : ''} key={name} onClick={() => go(name)}><Icon size={20}/><span>{name === 'Create bill' ? 'Bill' : name}</span></button>)}<button onClick={() => setDrawer(true)}><Menu size={20}/><span>More</span></button></nav>
    {invoice && <InvoiceDialog id={invoice} business={business} user={user} close={() => {setInvoice(null); if (currentPage === 'Create bill') go('Invoices')}} changed={changed}/>}
  </div>
}
export default App
