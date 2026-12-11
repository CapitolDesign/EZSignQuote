import { EstimatorParams, EstimatorRates, EstimateResult, QuoteData } from '../types';

export function calculateEstimate(e: EstimatorParams, t: EstimatorRates): EstimateResult {
  const n: string[] = [];
  const r = Number(e.height) || 0;
  const i = Number(e.length) || 0;
  const a = Number(e.quantity) || 1;
  const rawSqft = (r * i) / 144;
  const o = rawSqft > 0 ? Math.max(3, rawSqft) : 0;
  const s = e.material || 'HDU';
  const c = String(e.thickness || '1.5');
  const l = e.sides === 'Double';
  const u = !!e.v_groove;
  const d = !!e.acm_backer;
  const f = !!e.cst_material;
  const v = e.edge || 'Square';
  const y = e.texture || 'Smooth';
  const isWoodgrain = y === 'Grain';
  const p = isWoodgrain ? (Number(e.mask_percent) || 0) / 100 : 0;
  const m = Number(e.paint_colors) || 0;
  const h = Number(e.pms_matches) || 0;
  const g = Number(e.eyebolts) || 0;
  const _ = Number(e.vinyl_sqft) || 0;
  const b = (e.extras_desc || '').trim();
  const x = Number(e.extras_cost) || 0;
  const S = e.extras_mode || 'Integrated';
  const C = Number(t.LABOR_RATE_COMBINED) || 47;
  const ee = Number(t.RETAIL_FACTOR) || 1.18;

  n.push('### 1. Verbose Materials Math');
  if (rawSqft > 0 && rawSqft < 3) {
    n.push(`- **3 Sq Ft Unit Price Minimum Applied**: Dimensional area ${rawSqft.toFixed(2)} sqft is under 3.00 sqft — pricing calculated at \`3.00 sqft\` minimum.`);
  }
  const w = s === 'HDU' ? t.HDU_COSTS : t.CEDAR_COSTS;
  const T = Number(c) || 1.5;
  const E = Object.keys(w).map(key => ({
    num: parseFloat(key),
    key,
    cost: parseFloat(String(w[key])),
  }));
  let D = E.find(item => Math.abs(item.num - T) < 0.001);
  if (!D && E.length > 0) {
    D = E.reduce((prev, curr) => Math.abs(curr.num - T) < Math.abs(prev.num - T) ? curr : prev);
  }
  const te = D ? D.cost : s === 'HDU' ? 12.3 : 35;
  const drop = Number(t.SUBSTRATE_DROP) || 1.25;
  const O_full = o * te * drop;
  let O = O_full;

  if (f) {
    const cstDeduction = Number(t.CST_MATERIAL_DEDUCTION ?? 0.9);
    const netMult = Math.max(0, 1 - cstDeduction);
    O = O_full * netMult;
    n.push(`- **Substrate**: ${o.toFixed(2)} sqft @ $${te.toFixed(2)}/sqft x${drop.toFixed(2)} drop = $${O_full.toFixed(2)} (CST Material: ${(cstDeduction * 100).toFixed(0)}% deduction = \`$${O.toFixed(2)}\`)`);
  } else {
    n.push(`- **Substrate**: ${o.toFixed(2)} sqft @ $${te.toFixed(2)}/sqft x${drop.toFixed(2)} drop = \`$${O.toFixed(2)}\``);
  }

  const ne = l ? 2 : 1;
  const re = Number(t.SANDMASK_COST) || 3.75;
  const ie = isWoodgrain ? o * p * re * ne : 0;
  if (isWoodgrain && ie > 0) {
    n.push(`- **Sandmask**: ${o.toFixed(2)} sqft @ $${re.toFixed(2)} x ${p.toFixed(2)} coverage x${ne} sides = \`$${ie.toFixed(2)}\``);
  }

  const ae = Number(t.PMS_ADDER) || 20;
  const oe = h * ae;
  if (h > 0) n.push(`- **PMS Matching**: ${h} match(es) @$${ae.toFixed(2)} = \`$${oe.toFixed(2)}\``);

  const se = Number(t.EYEBOLT_COST) || 9;
  const ce = g * se;
  if (g > 0) n.push(`- **Eyebolts**: ${g} eyebolt(s) @$${se.toFixed(2)} = \`$${ce.toFixed(2)}\``);

  const k = Number(t.VINYL_COST) || 3;
  const A = _ * k;
  if (_ > 0) n.push(`- **Vinyl Graphics**: ${_.toFixed(2)} sqft @ $${k.toFixed(2)} = \`$${A.toFixed(2)}\``);

  const j = Number(t.ACM_COST) || 4.5;
  const le = d ? o * j : 0;
  if (d) n.push(`- **ACM Backer**: ${o.toFixed(2)} sqft @ $${j.toFixed(2)} = \`$${le.toFixed(2)}\``);

  const ue = S === 'Integrated' ? x : 0;
  if (ue > 0) n.push(`- **Integrated Extras (${b})**: \`$${ue.toFixed(2)}\``);

  const de = O + ie + oe + ce + A + le + ue;
  n.push(`**Total Raw Materials**: \`$${de.toFixed(2)}\``);
  n.push('');
  n.push('### 2. Verbose Labor & CNC Math');

  const M = Number(t.LABOR_PREP_MINS_TIME) || 1;
  const fe = Number(t.LABOR_PEBBLE_MINS_TIME) || 3;
  const N = Number(t.LABOR_GRAIN_MINS_TIME) || 4;
  const pe = Number(t.LABOR_PAINT_RATE_TIME) || 14;
  const me = Number(t.LABOR_MASK_MINS_TIME) || 3;

  const P = M * o;
  const he = y === 'Pebble' ? fe * o : 0;
  const F = y === 'Grain' ? N * o : 0;
  const I = m > 0 ? pe * o : 0;

  const ge = s === 'HDU'
    ? Number(t.DOUBLE_SIDED_MULT_HDU) || 0.5
    : Number(t.DOUBLE_SIDED_MULT_CEDAR) || 0.6;
  const _e = l ? 1 + ge : 1;
  const ve = u ? Number(t.V_GROOVE_MULT) || 1.5 : 1;
  const ye = ['Beveled', 'Rounded'].includes(v) ? 1.15 : 1;
  const L = isWoodgrain ? me * o * p * (l ? 2 : 1) : 0;
  const R = (P + he + F + I) * _e * ve * ye + L;
  const be = (C / 60) * R;
  n.push(`- **Labor Cost**: ${R.toFixed(1)} mins (Labor Side Mult: ${_e}x) @$${C.toFixed(2)}/hr = \`$${be.toFixed(2)}\``);

  const xe = s === 'HDU'
    ? Number(t.CNC_HDU_SQFT) || 6
    : Number(t.CNC_CEDAR_SQFT) || 5.25;
  const Se = l
    ? (s === 'HDU' ? Number(t.CNC_DOUBLE_MULT_HDU) || 2 : Number(t.CNC_DOUBLE_MULT_CEDAR) || 2)
    : 1;
  const Ce = o * xe * Se;
  n.push(`- **CNC Routing**: ${o.toFixed(2)} sqft @ $${xe.toFixed(2)}/sqft x${Se} = \`$${Ce.toFixed(2)}\``);

  const z = be + Ce;
  n.push(`**Total Production Ops**: \`$${z.toFixed(2)}\``);
  n.push('');
  n.push('### 3. Verbose Final Costing');

  const we = s === 'HDU'
    ? Number(t.MARKUP_HDU) || 1.9
    : Number(t.MARKUP_CEDAR) || 2.1;
  const Te = (de + z) * we;
  n.push(`**Wholesale Combined Base**: ($${de.toFixed(2)} + $${z.toFixed(2)}) x${we} markup = \`$${Te.toFixed(2)}\``);

  let rawEe = Te * (e.apply_retail ? ee : 1);
  let Ee = Math.round(rawEe / 5) * 5;
  if (e.use_discount && e.discount_pct > 0) {
    const discountVal = Ee * (e.discount_pct / 100);
    Ee -= discountVal;
    Ee = Math.round(Ee / 5) * 5;
    n.push(`- **Discount (${e.discount_pct}%)**: -$${discountVal.toFixed(2)}`);
  }
  if (x > 0 && S === 'Separate') {
    Ee += x;
    Ee = Math.round(Ee / 5) * 5;
    n.push(`- **Separate Extras (${b})**: +$${x.toFixed(2)}`);
  }

  const De = Ee * a;
  n.push(`**Calculated Unit Price**: \`$${Ee.toFixed(2)}\``);
  n.push(`**Total Price (${a} qty)**: \`$${De.toFixed(2)}\``);

  let Oe = rawSqft * (s === 'HDU' ? 1.25 : 3.5) * parseFloat(c);
  if (l) Oe *= 1.8;
  if (d) Oe += rawSqft * 1.5;

  const ke = Oe * a;
  const Ae = r + 2;
  const je = i + 2;
  const Me = parseFloat(c) * a + 2;
  const Ne = r + 5;
  const B = i + 5;
  const V = Math.ceil(parseFloat(c) * a + 4);
  const Pe = ke + 5;
  const Fe = [Ae, je, Me].sort((x1, x2) => x2 - x1);
  const Ie = Fe[0];
  const Le = 2 * (Fe[1] + Fe[2]);
  const Re = Pe <= 150 && Ie <= 108 && Ie + Le <= 165;
  let ze = 'Box';
  const Be = Re ? 'UPS GROUND' : 'LTL FREIGHT';
  let Ve = Pe;
  let He = `${Math.round(Ae)}x${Math.round(je)}x${Math.round(Me)}`;

  if (!Re) {
    ze = 'Crate';
    const crateE = Ne;
    const crateT = B;
    const crateN = ((4 * crateE + 4 * crateT + 2 * crateT) / 12) * 0.5 * 2.9;
    const crateR = ((crateE * crateT * 2 + crateE * V * 2 + crateT * V * 2) / 144) * 1.5;
    Ve = ke + Math.round((crateN + crateR + 7) * 1.15 * 10) / 10;
    He = `${Math.round(Ne)}x${Math.round(B)}x${Math.round(V)}`;
  }

  let Ue = '';
  if (Re) {
    if (Ie > 48 || Fe[1] > 30 || Pe > 50) Ue = ' (Handling Fee applies)';
    if (Ie > 96 || Ie + Le > 130) Ue = ' (Large Package Surcharge)';
  }

  return {
    unitPrice: Math.max(0, Ee),
    totalPrice: Math.max(0, De),
    shipWeight: Math.round(Ve * 10) / 10,
    shipDims: He,
    packType: ze,
    carrierRec: Be + Ue,
    workList: n,
  };
}

export function generateSignDescription(e: EstimatorParams): string {
  const method = e.texture === 'Smooth' ? 'Routed' : 'Sandblasted';
  const textureLabel = e.texture === 'Grain' ? 'Woodgrain' : e.texture === 'Pebble' ? 'Pebble' : 'Smooth';
  const materialLabel = e.material === 'Cedar' ? 'Western Red Cedar' : e.material;

  let paintLabel = 'unpainted';
  if (e.paint_colors === 0) {
    paintLabel = 'unpainted';
  } else if (e.white_only) {
    paintLabel = 'primed only';
  } else {
    paintLabel = `painted ${e.paint_colors} colors`;
  }
  if (e.pms_matches > 0) {
    paintLabel += ` (${e.pms_matches} PMS)`;
  }

  const parts = [
    `${method}`,
    `${e.height}" x ${e.length}" x ${e.thickness}"`,
    `${e.sides} Sided`,
    `${materialLabel} Substrate`,
  ];

  const isCedar = e.material === 'Cedar';
  const isSandblastedWood = isCedar && e.texture === 'Grain';
  if (!isSandblastedWood) {
    parts.push(`${textureLabel} Texture`);
  }

  parts.push(paintLabel);

  if (e.v_groove) parts.push('V-Groove Carved');
  if (e.acm_backer) parts.push('ACM Backer Board');
  if (e.eyebolts > 0) parts.push(`${e.eyebolts}x Mounting Eyebolts`);
  if (e.vinyl_sqft > 0) parts.push('Printed Vinyl Graphics');
  if (e.extras_desc) parts.push(e.extras_desc);

  return parts.join(', ');
}

export function determineQBItem(desc: string, isShipping = false): string {
  if (isShipping) return 'Capitol Design:305';
  const text = (desc || '').toLowerCase();
  if (text.includes('crating') || text.includes('shipping') || text.includes('freight')) {
    return 'Capitol Design:305';
  }
  if (text.includes('install')) {
    return 'Capitol Design:304';
  }
  const isRouted = text.includes('routed') || text.includes('smooth');
  const isUnpainted = text.includes('unpainted') || text.includes('un-painted') || text.includes('raw') || text.includes('no paint');

  if (isRouted) {
    return isUnpainted ? 'Capitol Design:307' : 'Capitol Design:309';
  }
  return isUnpainted ? 'Capitol Design:300' : 'Capitol Design:301';
}

export function generateQBIIF(quote: QuoteData): string {
  const estNum = quote.estimateNumber || '11300';
  const clientName = quote.client || 'Unspecified Client';
  const rawDate = quote.date || new Date().toLocaleDateString();
  const d = new Date(rawDate);
  const dateStr = !isNaN(d.getTime())
    ? `${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getDate().toString().padStart(2, '0')}/${d.getFullYear()}`
    : rawDate;
  const project = (quote.project || 'Project').replace(/"/g, "''");
  const terms = (quote.terms || '').replace(/"/g, "''");

  let iif = '!TRNS\tTRNSTYPE\tDATE\tACCNT\tNAME\tAMOUNT\tDOCNUM\tMEMO\tTERMS\n';
  iif += '!SPL\tTRNSTYPE\tDATE\tACCNT\tNAME\tAMOUNT\tDOCNUM\tMEMO\tQNTY\tPRICE\tINVITEM\tTAXABLE\n';
  iif += '!ENDTRNS\n';

  let grandTotal = 0;
  interface SplitRow {
    item: string;
    desc: string;
    qty: number;
    price: number;
    amount: number;
    taxable: string;
  }
  const splitRows: SplitRow[] = [];

  quote.items.forEach(item => {
    const rawDesc = (item.desc || '').replace(/\r?\n|\r/g, ' ').trim();
    const qty = item.qty || 1;
    const price = item.price || 0;
    const lineTotal = qty * price;
    const qbItemCode = determineQBItem(rawDesc, false);
    grandTotal += lineTotal;
    splitRows.push({
      item: qbItemCode,
      desc: rawDesc,
      qty,
      price,
      amount: lineTotal,
      taxable: 'N',
    });
  });

  if (quote.shipping.enabled && quote.shipping.price > 0) {
    const shipPrice = quote.shipping.price;
    grandTotal += shipPrice;
    splitRows.push({
      item: 'Capitol Design:305',
      desc: quote.shipping.description || 'Packaging & Freight charges',
      qty: 1,
      price: shipPrice,
      amount: shipPrice,
      taxable: 'N',
    });
  }

  if (quote.tax.applied && quote.tax.rate > 0) {
    const taxAmount = grandTotal * (quote.tax.rate / 100);
    grandTotal += taxAmount;
  }

  iif += `TRNS\tESTIMATE\t${dateStr}\tEstimates\t"${clientName}"\t${grandTotal.toFixed(2)}\t${estNum}\t"${project}"\t"${terms}"\n`;

  splitRows.forEach(row => {
    const splitAmount = (-row.amount).toFixed(2);
    const negQty = -Math.abs(row.qty);
    const cleanDesc = row.desc.replace(/"/g, "''");
    iif += `SPL\tESTIMATE\t${dateStr}\t\t"${clientName}"\t${splitAmount}\t${estNum}\t"${cleanDesc}"\t${negQty}\t${row.price.toFixed(2)}\t"${row.item}"\t${row.taxable}\n`;
  });

  iif += 'ENDTRNS\n';
  return iif;
}
