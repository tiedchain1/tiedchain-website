export const clean = value => String(value ?? '').trim();
export const keyFor = value => clean(value).normalize('NFD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
export const sum = values => values.reduce((total, value) => total + value, 0);

export function amount(value) {
  let text = clean(value).replace(/[€£$\s]/g, '');
  if (!text) return null;
  if (typeof value !== 'number') {
    if (text.includes('.') && text.includes(',')) {
      text = text.lastIndexOf('.') > text.lastIndexOf(',')
        ? text.replace(/,/g,'') : text.replace(/\./g,'').replace(',','.');
    } else {
      text = text.replace(',','.');
    }
    if (!/^(?:\+)?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return NaN;
  }
  const number = typeof value === 'number' ? value : Number(text);
  return Number.isFinite(number) && number >= 0 && number <= 1e12 ? number : NaN;
}

let loading;
let api;
async function excel() {
  if (window.tcSheets) return window.tcSheets();
  if (window.XLSX) return window.XLSX;
  if (!loading) loading = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = '/assets/xlsx.full.min.js';
    script.onload = () => resolve(window.XLSX);
    script.onerror = () => { script.remove(); reject(new Error('The Excel reader could not load. Please try again.')); };
    document.head.append(script);
  }).catch(error => { loading = null; throw error; });
  api = await loading;
  return api;
}

export function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else value += char;
      continue;
    }
    if (char === delimiter || char === '\n' || char === '\r') {
      row.push(value);
      value = '';
      closed = false;
      if (char !== delimiter) {
        rows.push(row);
        if (rows.length >= 1500) return rows;
        row = [];
        if (char === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (closed) {
      if (char !== ' ' && char !== '\t') throw new Error('A quoted cell has extra text after its closing quote.');
    } else if (char === '"' && !value.trim()) {
      value = '';
      quoted = true;
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error('A quoted cell is missing its closing quote.');
  if (row.length || value || closed) rows.push([...row, value]);
  return rows;
}

function delimiterFor(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  const peaks = { ...counts };
  let quoted = false;
  let lines = 0;
  let first = null;
  for (let i = 0; i < text.length && lines < 16; i++) {
    const char = text[i];
    if (char === '"') quoted = !quoted;
    else if (!quoted && Object.hasOwn(counts, char)) {
      counts[char]++;
      peaks[char] = Math.max(peaks[char], counts[char]);
    } else if (!quoted && char === '\n') {
      lines++;
      if (!first && Math.max(...Object.values(counts)) >= 3) first = { ...counts };
      for (const candidate of Object.keys(counts)) counts[candidate] = 0;
    }
  }
  const scores = first ?? peaks;
  return Object.keys(scores).sort((a,b) => scores[b] - scores[a])[0];
}

export async function readRows(file,prices=false) {
  const ext = file.name.split('.').at(-1).toLowerCase();
  if (!['xlsx','xls','csv','tsv'].includes(ext)) throw new Error('Choose an Excel (.xlsx or .xls), CSV or TSV file.');
  if (!file.size || file.size > 12 * 1024 * 1024) throw new Error('Choose a non-empty spreadsheet under 12 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (ext === 'csv' || ext === 'tsv') {
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
    const text = new TextDecoder(encoding).decode(bytes);
    return parseDelimited(text, ext === 'tsv' ? '\t' : delimiterFor(text));
  }
  if (ext === 'xlsx' && (bytes[0] !== 80 || bytes[1] !== 75)) throw new Error('Save the spreadsheet as a valid .xlsx workbook.');
  const lib = await excel();
  try {
    const book = lib.read(bytes,{ type:'array', cellDates:true, sheetRows:1500, sheets:0 });
    const first = book.Sheets[book.SheetNames[0]];
    if (!first?.['!ref']) return [];
    const range = lib.utils.decode_range(first['!ref']);
    if (range.e.c > 1023) throw new Error('The first worksheet is too wide.');
    range.s.r = range.s.c = 0;
    const rows = lib.utils.sheet_to_json(first,{ header:1, raw:true, defval:null, range });
    // Preserve zero-padded SKU codes and displayed percentages for price lists.
    if(prices) rows.forEach((row,r)=>row.forEach((v,c)=>{
      const cell=first[lib.utils.encode_cell({r,c})];
      if(cell?.t==='n'&&cell.w&&(/%$/.test(cell.w)||/^0[0-9]+$/.test(cell.w)))row[c]=cell.w;
    }));
    return rows;
  } catch {
    throw new Error('Could not read the first worksheet. Check that the workbook is valid and unprotected.');
  }
}

export async function writeWorkbook(file, sheets) {
  const lib = await excel();
  const book = lib.utils.book_new();
  for (const [name, rows] of sheets) {
    const sheet = lib.utils.aoa_to_sheet(rows);
    const width=rows.slice(0,100).reduce((n,r)=>Math.max(n,r.length),0);
    sheet['!cols'] = Array.from({length:width},(_,col) => ({
      wch: Math.min(42, Math.max(10, ...rows.slice(0,100).map(row => clean(row[col]).length)) + 2)
    }));
    lib.utils.book_append_sheet(book,sheet,name);
  }
  lib.writeFile(book,file,{ compression:true });
}

export function readProducts(rows, header, limit, read) {
  const report = { items:[], skipped:0, examples:[], truncated:false };
  for (let i = header + 1; i < rows.length; i++) {
    if (rows[i].every(value => !clean(value))) continue;
    if (report.items.length === limit) { report.truncated = true; break; }
    try {
      report.items.push(read(rows[i],i + 1));
    } catch (error) {
      report.skipped++;
      if (report.examples.length < 3) report.examples.push(`Row ${i + 1}: ${error.message}`);
    }
  }
  if (!report.items.length) throw new Error(report.examples[0] ?? 'No products were found below the column headers.');
  return report;
}
