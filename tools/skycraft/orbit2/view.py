"""Standalone teacher-facing results viewer; no astronomy computed in the UI."""
import argparse,json,html
from pathlib import Path

def chart(p):
    s=p['samples']; xs=[v['rangeAU'] for v in s];ys=[v['rangeRateAUPerYear'] for v in s]; xmin,xmax=min(xs),max(xs);ymin,ymax=min(ys),max(ys)
    W,H=680,350;left,right,top,bottom=80,660,22,294
    def px(x):return left+(x-xmin)/(xmax-xmin)*(right-left)
    def py(y):return bottom-(y-ymin)/(ymax-ymin)*(bottom-top)
    out=[f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Профиль правдоподобия, расстояние и лучевая скорость">']
    for i in range(6):
        x=xmin+i/5*(xmax-xmin);y=ymin+i/5*(ymax-ymin)
        out.append(f'<path d="M{px(x):.2f} {top} V{bottom} M{left} {py(y):.2f} H{right}" stroke="#dde3e9" fill="none"/>')
        out.append(f'<text x="{px(x):.2f}" y="{bottom+19}" text-anchor="middle">{x:.3f}</text><text x="{left-9}" y="{py(y)+4:.2f}" text-anchor="end">{y:.3f}</text>')
    for v in s:
        good=v['deltaChi2']<=p['thresholdDeltaChi2'];color=('#197b62' if v['elements']['e']<1 else '#bb652d') if good else '#c7ced7';r=3.0 if good else 1.4
        out.append(f'<circle cx="{px(v["rangeAU"]):.2f}" cy="{py(v["rangeRateAUPerYear"]):.2f}" r="{r}" fill="{color}"><title>ρ={v["rangeAU"]:.4f}, ρ̇={v["rangeRateAUPerYear"]:.4f}; Δχ²={v["deltaChi2"]:.2f}; e={v["elements"]["e"]:.3f}</title></circle>')
    out.append(f'<path d="M{left} {top} V{bottom} H{right}" stroke="#293648" fill="none"/><text x="{(left+right)/2}" y="{H-10}" text-anchor="middle">Расстояние ρ, а. е.</text><text x="17" y="{(top+bottom)/2}" transform="rotate(-90 17 {(top+bottom)/2})" text-anchor="middle">Лучевая скорость, а. е./год</text></svg>')
    return ''.join(out)

def make(root,out):
    data=json.loads((root/'summary.json').read_text());profiles={a:json.loads((root/f'profile-{a}.json').read_text()) for a in [34,182,365]};planner=json.loads((root/'next-observation.json').read_text())
    blocks=[]
    for r in data['runs']:
        a=r['nominalArcDays'];s=r['sigmaArcsec'];rows=[]
        for m,label in [('circular','Круговая'),('parabolic','Параболическая'),('free','Свободная')]:
            v=r['models'][m];e=v['elements'];period=f'{e["periodYears"]:.2f}' if e['periodYears'] is not None else '—'
            rows.append(f'<tr><th>{label}</th><td>{v["trainRmsArcsec"]:.2f}</td><td>{v["holdoutErrorArcsec"][0]:.2f}</td><td>{v["holdoutErrorArcsec"][1]:.2f}</td><td>{e["e"]:.4f}</td><td>{period}</td></tr>')
        g=r['gauss'];info=(f'Лучшее предварительное решение Гаусса: RMS {g[0]["trainRmsArcsec"]:.2f}″. Проверка только конечной выборки троек, без уточнения.' if g else 'Гаусс: среди исследованных троек нет решения с положительными расстояниями.')
        blocks.append(f'<section class="result" data-arc="{a}" data-sigma="{s}"'+('' if a==34 and s==10 else ' hidden')+f'><h2>{a} суток · {len(r["days"])} наблюдений</h2><p>Проверочные даты: {r["holdoutDays"][0]} и {r["holdoutDays"][1]} суток от первого наблюдения. При совпадении дат оба столбца относятся к одному наблюдению.</p><div class="scroll"><table><thead><tr><th>Орбита</th><th>RMS, ″</th><th>Прогноз 1, ″</th><th>Прогноз 2, ″</th><th>e</th><th>T, лет</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div><p>{info}</p></section>')
    graphs=[]
    for a,p in profiles.items():
        r=p['acceptedRangeAU'];d=p['acceptedRangeRateAUPerYear'];graphs.append(f'<section class="profile" data-arc="{a}"'+('' if a==34 else ' hidden')+f'><h2>Пространство возможных орбит · {a} суток</h2><p>Δχ² ≤ 5,99; расстояние {r[0]:.3f}–{r[1]:.3f} а. е.; лучевая скорость {d[0]:.3f}–{d[1]:.3f} а. е./год.</p>{chart(p)}<p><span class="bound">●</span> Связанные орбиты · <span class="unbound">●</span> Несвязанные орбиты · <span class="excluded">●</span> Вне порога. Масштаб осей меняется между дугами. Сетка конечна, не является полным доверительным множеством.</p></section>')
    text='''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SkyCraft — определение орбиты</title><style>
body{font:16px/1.5 system-ui,sans-serif;background:#f7f9fb;color:#213043;margin:0}main{max-width:950px;margin:auto;padding:24px}h1{font-size:clamp(25px,4vw,36px);line-height:1.15}h2{font-size:21px}p{max-width:80ch}section{background:white;border:1px solid #d6dde5;border-radius:12px;padding:18px;margin:18px 0}.controls{display:flex;flex-wrap:wrap;gap:14px}label{display:flex;flex-direction:column;gap:4px}select{font:inherit;padding:8px;border:1px solid #8494a6;border-radius:6px;background:white;color:#213043}.scroll{overflow-x:auto}table{border-collapse:collapse;min-width:540px;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;border-bottom:1px solid #dde3e9;padding:9px}th:first-child{text-align:left}svg{width:100%;height:auto}svg text{font:12px system-ui;fill:#293648}.bound{color:#197b62}.unbound{color:#bb652d}.excluded{color:#9ba6b3}small{color:#53667b}[hidden]{display:none!important}
</style><main><small>SKYCRAFT-URANUS-002 · исследовательский прототип</small><h1>Как возникает знание об орбите</h1><p>Синтетические геоцентрические наблюдения 1781–1782 годов. Известны только направления на объект, положения Земли и ошибки измерений. Сравните круговую, параболическую и свободную орбиты. Модель двух тел, источник данных Moshier; это не оригинальные наблюдения Гершеля.</p><div class="controls"><label>Дуга наблюдений<select id="arc"><option>7</option><option selected>34</option><option>182</option><option>365</option></select></label><label>Ошибка одной координаты, ″<select id="sigma"><option>1</option><option selected>10</option><option>60</option></select></label></div>'''+''.join(blocks)+''.join(graphs)+'''<p id="noProfile" hidden>Карта профильного правдоподобия рассчитана для дуг 34, 182, 365 суток и погрешности 10″.</p><section><h2>Следующее наблюдение</h2><p>Для 34 суток и 10″ среди {{N}} исследованных допустимых точек первое доступное по элонгации наблюдение через {{FIRSTDAY}} суток имеет максимальный разброс предсказаний {{FIRSTSPREAD}}°. Через {{BESTDAY}} суток разброс достигает {{BESTSPREAD}}°. Это иллюстрация различимости гипотез, а не рекомендация ждать: учитывается только солнечная элонгация, не ночное небо, погода или вероятность потерять объект.</p></section><p><small>Все таблицы и точки построены из сохранённых численных результатов. UI ничего не подгоняет. Историческая точность эфемерид SkyMap и реальные браузерные проверки остаются открытыми.</small></p></main><script>
function update(){const a=document.getElementById('arc').value,s=document.getElementById('sigma').value;let shown=0;for(const e of document.querySelectorAll('.result'))e.hidden=e.dataset.arc!==a||e.dataset.sigma!==s;for(const e of document.querySelectorAll('.profile')){e.hidden=e.dataset.arc!==a||s!=='10';if(!e.hidden)shown++;}document.getElementById('noProfile').hidden=shown>0;}document.getElementById('arc').addEventListener('change',update);document.getElementById('sigma').addEventListener('change',update);update();
</script></html>'''
    first,best=planner['firstEligible'],planner['maxSpreadEligible']
    assert first and best
    for k,v in {'N':planner['nModels'],'FIRSTDAY':first['daysAfterLast'],'FIRSTSPREAD':f'{first["maxPairwiseAngularSpreadDeg"]:.3f}','BESTDAY':best['daysAfterLast'],'BESTSPREAD':f'{best["maxPairwiseAngularSpreadDeg"]:.2f}'}.items():text=text.replace('{{'+k+'}}',str(v).replace('.',','))
    out.write_text(text)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root',type=Path);p.add_argument('out',type=Path);a=p.parse_args();make(a.root,a.out)
