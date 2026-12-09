export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const today = () => new Date().toISOString().slice(0, 10);

export function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.style.display = "none"), 2600);
}

export const days = d => (d ? Math.ceil((new Date(d) - new Date(today())) / 864e5) : null);

export function dlBadge(o) {
  const n = days(o.deadline);
  if (n === null) return '<span class="pill mut">unknown</span>';
  if (n < 0) return '<span class="pill bad">expired</span>';
  if (n <= 14) return `<span class="pill warn">${n} d left</span>`;
  return `<span class="pill ok">${o.deadline}</span>`;
}

export const pctVal = v => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
};

export const meter = v => {
  const p = pctVal(v);
  return `<span class="meter"><b style="width:${p}%"></b></span> <b>${p}%</b>`;
};

export function dlFile(name, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
}

export function parseCsvLine(line) {
  const result = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) { result.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  result.push(cur.trim());
  return result;
}
