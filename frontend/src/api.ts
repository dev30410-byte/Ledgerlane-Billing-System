export type Role = 'owner' | 'admin' | 'cashier'
export type Method = 'cash' | 'upi' | 'card' | 'bank'
export interface User { id: string; name: string; email: string; role: Role; active: boolean; business_id: string }
export interface Business { id: string; name: string; currency: string; timezone: string; address: string; invoice_prefix: string }
export interface Product { id: string; name: string; sku: string; barcode: string | null; category_id: string | null; image_url: string; purchase_price: number; selling_price: number; tax_rate: number; stock: number; low_stock: number }
export interface Category { id: string; name: string }
export interface Customer { id: string; name: string; phone: string; email: string; address: string; outstanding: number }
export interface Item { id: string; product_id: string; product_name: string; quantity: number; unit_price: number; tax_rate: number; net: number; tax: number; returned: number }
export interface Invoice { id: string; number: string; customer_name: string; customer_id: string | null; created_at: string; subtotal: number; discount: number; tax: number; total: number; balance: number; items?: Item[]; payments?: Payment[] }
export interface Payment { id: string; invoice_id: string; invoice_number: string; method: Method; amount: number; kind: 'payment' | 'refund'; created_at: string }
export interface Movement { id: string; product_id: string; quantity: number; reason: string; created_at: string }
export interface Point { date: string; sales: number }
export interface TopProduct { name: string; quantity: number; sales: number }
export interface LowProduct { id: string; name: string; sku: string; stock: number }
export interface Dashboard { today: number; yesterday: number; month: number; invoice_count: number; product_count: number; low_stock_count: number; low_stock: LowProduct[]; series: Point[]; top_products: TopProduct[] }
export interface Report { revenue: number; invoice_count: number; returns: number; series: Point[]; top_products: TopProduct[]; payments: { method: Method; kind: string; amount: number }[] }
export interface Session { user: User; business: Business }
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api' + path, { method, credentials: 'same-origin', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch { throw new Error('Connection unavailable. Check your internet connection and try again.') }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.detail
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((x: {msg: string}) => x.msg).join('; ') : 'Unable to complete the request.')
  }
  return data as T
}
export function currency(value: number, code: string) {
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(Number(value)) }
  catch { return code + ' ' + Number(value).toFixed(2) }
}
export function dateLabel(value: string, zone?: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone }).format(new Date(value))
}
export function initials(name: string) { return name.split(' ').filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('') }
