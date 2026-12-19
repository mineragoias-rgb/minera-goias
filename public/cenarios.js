/* Demonstração visual do contrato do motor. Trocar `profiles` por resultados da API do Squad 2. */
(()=>{
  const $=id=>document.getElementById(id);
  // The existing panel predates this view. Wrap its router so the new tab uses
  // the same shell, sidebar, authentication and active-state behavior.
  const panelView=window.view;
  if(typeof panelView==='function')window.view=name=>{
    if(name==='scenarios'){
      ['overview','sources','admin','atlas','panorama','radar','scenarios'].forEach(key=>$(key+'-view').hidden=key!=='scenarios');
      document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view==='scenarios'));
      location.hash='#cenarios';
      return;
    }
    $('scenarios-view').hidden=true;
    return panelView(name);
  };
  const profiles={conservador:{label:'CONSERVADOR',growth:.004,energy:1.00},referencia:{label:'REFERÊNCIA',growth:.011,energy:1.14},expansao:{label:'EXPANSÃO',growth:.020,energy:1.31}};
  const years=Array.from({length:14},(_,i)=>2027+i);
  const fmt=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
  const calculate=()=>{
    const profile=profiles[$('kind').value],utilization=+$('utilization').value/80,efficiency=+$('efficiency').value/100;
    return years.map((year,index)=>({year,value:profile.energy*Math.pow(1+profile.growth,index)*utilization*(1-efficiency)}));
  };
  const draw=()=>{
    const rows=calculate(),reference=profiles.referencia.energy*Math.pow(1+profiles.referencia.growth,13);
    const max=Math.max(...rows.map(x=>x.value),reference,1.8)*1.14,w=760,h=300,left=52,bottom=245,right=20,top=22;
    const x=i=>left+i*(w-left-right)/(rows.length-1),y=v=>bottom-v/max*(bottom-top);
    const points=rows.map((r,i)=>`${x(i)},${y(r.value)}`).join(' ');
    const area=`${left},${bottom} ${points} ${x(rows.length-1)},${bottom}`;
    let svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Projeção de demanda energética de 2027 a 2040, em TWh">`;
    for(let i=0;i<5;i++){const value=max*i/4,py=y(value);svg+=`<line x1="${left}" x2="${w-right}" y1="${py}" y2="${py}" stroke="#e8eef3"/><text x="${left-9}" y="${py+4}" text-anchor="end" fill="#667985" font-size="11">${fmt(value)}</text>`}
    svg+=`<path d="M ${area}" fill="#dceef7"/><polyline points="${points}" fill="none" stroke="#0f6fb0" stroke-width="3" stroke-linejoin="round"/>`;
    rows.forEach((r,i)=>{if(i%2===0||i===rows.length-1)svg+=`<circle cx="${x(i)}" cy="${y(r.value)}" r="3.5" fill="#fff" stroke="#0f6fb0" stroke-width="2"/><text x="${x(i)}" y="${bottom+22}" text-anchor="middle" fill="#667985" font-size="10">${r.year}</text>`});
    svg+='<text x="4" y="15" fill="#667985" font-size="10">TWh</text></svg>';$('chart').innerHTML=svg;
    $('table').innerHTML=`<table><thead><tr><th>Ano</th><th>Demanda estimada · TWh</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.year}</td><td>${fmt(r.value)}</td></tr>`).join('')}</tbody></table>`;
    const last=rows.at(-1).value,variation=(last/reference-1)*100;$('result-2040').textContent=`${fmt(last)} TWh`;$('result-variation').textContent=`${variation>=0?'+':''}${fmt(variation)}%`;$('status').textContent=profiles[$('kind').value].label;
    $('utilization-value').textContent=`${$('utilization').value}%`;$('efficiency-value').textContent=`${$('efficiency').value}%`;
  };
  ['kind','utilization','efficiency'].forEach(id=>$(id).addEventListener('input',draw));
  $('reset').addEventListener('click',()=>{$('kind').value='referencia';$('utilization').value=80;$('efficiency').value=0;draw()});
  draw();
})();
