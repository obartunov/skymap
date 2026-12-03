/* ── Численный поиск событий ── */
/* Generic bounded time-crossing search. The evaluator provides the
   signed (already wrapped, if periodic) deviation from the target.
   No astronomical values, global observer, date, DOM, or UI here.
   `direction` is physical/chronological, independent of search order.
   The starting instant remains excluded; the far endpoint is included.
   The existing periodic discontinuity rejection rule is retained. */
function searchTimeCrossing({ from, to, step, evaluate, period = null,
                              direction = "increasing", tolerance = 1000 }){
  validateSearchDomain(Math.min(from,to), Math.max(from,to), step);
  if (!Number.isFinite(tolerance) || tolerance <= 0 ||
      !["increasing","decreasing","either"].includes(direction))
    throw new RangeError("invalid crossing tolerance or direction");
  const sign = to < from ? -1 : 1;
  const value = t => {
    const v = evaluate(t);
    if (!Number.isFinite(v)) throw new Error(`searchTimeCrossing: nonfinite value at ${t}`);
    return v;
  };
  let t0 = from, f0 = value(from);
  while (t0 !== to){
    const t = sign > 0 ? Math.min(t0 + step,to) : Math.max(t0 - step,to);
    if (t === t0) throw new RangeError("searchTimeCrossing: step no longer advances");
    const f = value(t);
    // Keep the initial instant excluded, but include a zero reached in
    // the direction of traversal. Classify the crossing in physical time.
    const rising = sign > 0 ? f0 < 0 && f >= 0 : f0 > 0 && f <= 0;
    const falling = sign > 0 ? f0 > 0 && f <= 0 : f0 < 0 && f >= 0;
    const accepted = direction === "decreasing" ? falling : direction === "either" ? rising || falling : rising;
    if (accepted && Math.abs(f-f0) < (period || Infinity)/4){
      if (f === 0) return t;
      let a = Math.min(t0,t), b = Math.max(t0,t);
      while (b-a > tolerance){
        const c = (a+b)/2;
        if (c === a || c === b) break;
        const fc = value(c), left = value(a);
        if ((left < 0) === (fc < 0)) a=c; else b=c;
      }
      return (a+b)/2;
    }
    t0=t; f0=f;
  }
  return null;
}
