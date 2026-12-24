// Fișier CSV pe care Excelul românesc îl deschide direct: separator „;",
// zecimale cu virgulă, diacritice păstrate (BOM la început).

const celula = (v: string | number): string => {
  const t = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : v
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

export function csv(rows: (string | number)[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(celula).join(';')).join('\r\n') + '\r\n'
}

/** Descarcă textul ca fișier, fără să treacă prin server. */
export function descarca(nume: string, continut: string, tip = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([continut], { type: tip }))
  const a = document.createElement('a')
  a.href = url
  a.download = nume
  document.body.appendChild(a)
  a.click()
  a.remove()
  // browserul are nevoie de adresă până pornește descărcarea
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
