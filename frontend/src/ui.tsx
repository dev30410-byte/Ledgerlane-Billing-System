import { api } from './api'
import { useEffect, useState, type ReactNode, type FormEvent } from 'react'
import { AlertCircle, ArrowDownToLine, Check, LoaderCircle, X, type LucideIcon } from 'lucide-react'
export function useLoad<T>(path: string | null, revision = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!path) { setLoading(false); return }
    let live = true
    setLoading(true); setError('')
    api<T>(path).then(v => { if (live) setData(v) }).catch(e => { if (live) setError(e.message) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [path, revision])
  return { data, error, loading }
}
export function Button({ children, onClick, variant = 'primary', type = 'button', disabled = false, icon: Icon }: {children: ReactNode; onClick?: () => void; variant?: 'primary'|'secondary'|'ghost'|'danger'; type?: 'button'|'submit'; disabled?: boolean; icon?: LucideIcon}) {
  return <button type={type} className={'btn btn-' + variant} onClick={onClick} disabled={disabled}>{Icon && <Icon size={17}/ >}{children}</button>
}
export function Field({ label, children, hint }: {label: string; children: ReactNode; hint?: string}) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Modal({ title, subtitle, onClose, children, wide = false }: {title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean}) {
  useEffect(() => { const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', fn); return () => window.removeEventListener('keydown', fn) }, [onClose])
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className={'modal ' + (wide ? 'modal-wide' : '')} role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={19}/></button></div>{children}</section></div>
}
export function FormModal({ title, subtitle, close, save, children, wide = false }: {title: string; subtitle?: string; close: () => void; save: (form: FormData) => Promise<void>; children: ReactNode; wide?: boolean}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget); setBusy(true); setError('')
    try { await save(form); close() } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Modal title={title} subtitle={subtitle} onClose={close} wide={wide}><form onSubmit={submit}><div className="modal-body">{children}{error && <Notice message={error}/>}</div><div className="modal-actions"><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit" disabled={busy} icon={busy ? LoaderCircle : Check}>{busy ? 'Saving…' : 'Save changes'}</Button></div></form></Modal>
}
export function Notice({message}: {message: string}) { return <div className="notice" role="alert"><AlertCircle size={17}/><span>{message}</span></div> }
export function Loading() { return <div className="loading"><LoaderCircle className="spin" size={22}/> Loading workspace…</div> }
export function Empty({title, text}: {title: string; text?: string}) { return <div className="empty"><strong>{title}</strong>{text && <p>{text}</p>}</div> }
export function PageHead({title, description, action}: {title: string; description: string; action?: ReactNode}) { return <div className="page-head"><div><h1>{title}</h1><p>{description}</p></div>{action}</div> }
export function PanelHead({title, subtitle, action}: {title: string; subtitle?: string; action?: ReactNode}) { return <div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div> }
export function ExportLink({href, children}: {href: string; children: ReactNode}) { return <a className="btn btn-secondary" href={href} download><ArrowDownToLine size={16}/>{children}</a> }
