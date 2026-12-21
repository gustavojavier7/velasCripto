'use strict';
const ATG = (() => {
  const defaults = {w:48,r:5,u:5,h:12,f:0.1,n:1000,b:315};
  const labels = ['BAJISTA','NEUTRAL','ALCISTA'];
  function closed(data,now) {
    const rows=data.filter(v=>v[6]!=null && +v[6]<now).map(v=>[+v[0],+v[1],+v[4],+v[6]]);
    rows.forEach(([start,o,c,end],i)=>{
      if(![start,o,c,end].every(Number.isFinite)||o<=0||c<=0||end<start||(i&&start!==rows[i-1][3]+1))
        throw Error('Velas inválidas o discontinuas. Volvé a consultar.');
    });
    return rows;
  }
  function analyze(input,p=defaults) {
    const {w,r,u,h,f,n,b}=p;
    if(![w,r,h,n,b].every(Number.isInteger)||w-r<2||r<0||r>25||h<1||b<1||!(u>0&&u<=100)||!(f>=0&&f<=5)||n<1)
      throw Error('Revisá los parámetros. La menor ventana debe ser de al menos 2 retornos.');
    const a=input.slice(-n), last=a.length-1, max=w+r;
    if(last<max) throw Error('Se necesitan al menos '+(max+1)+' velas cerradas.');
    const log=a.map((v,i)=>i?Math.log(v[2]/a[i-1][2]):0);
    // Al añadir por la izquierda, cada retorno previo gana una unidad de peso.
    function sample(t) {
      let R=0,V=0,A=0,E=0;
      const g=[];
      for(let j=1;j<=max;j++){
        const x=log[t-j+1];
        A+=R-(j-1)*x; R+=x; V+=Math.abs(x);
        if(j===w) E=V?100*R/V:0;
        if(j>=w-r)g.push(V?100*A/((j-1)*V):0);
      }
      const up=g.filter(x=>x>=u).length, down=g.filter(x=>x<=-u).length;
      return {t,g,E,up,down,v:up-down,dir:Math.sign(up-down)};
    }
    const cur=sample(last), history=[], trades=[], phases=Array.from({length:h},()=>({cash:1/h,qty:0,price:0}));
    const begin=Math.max(max,last-h-b+1);
    for(let t=Math.max(max,last-47);t<=last;t++)history.push(sample(t));
    let peak=1,dd=0;
    for(let t=begin;t<last;t++){
      const slot=phases[(t-begin)%h],o=a[t+1][1],c=a[t+1][2];
      if(t+h<=last&&cur.dir&&sample(t).v===cur.v){
        const change=a[t+h][2]/o-1;
        const net=cur.dir*change-f/100*(2+change);
        trades.push({entry:a[t+1][0],exit:a[t+h][3]+1,o,close:a[t+h][2],net});
        slot.price=o; slot.qty=cur.dir*slot.cash/o; slot.cash*=1-f/100;
      }
      const end=phases[(t-begin+1)%h];
      if(end.qty){
        end.cash+=end.qty*(c-end.price)-Math.abs(end.qty)*c*f/100;
        end.qty=0;
      }
      const equity=phases.reduce((s,x)=>s+x.cash+x.qty*(c-x.price),0);
      peak=Math.max(peak,equity); dd=Math.min(dd,equity/peak-1);
    }
    const nets=trades.map(x=>x.net).sort((a,b)=>a-b),count=nets.length;
    const gain=nets.reduce((s,x)=>s+Math.max(x,0),0),loss=nets.reduce((s,x)=>s+Math.max(-x,0),0);
    const wins=nets.filter(x=>x>0).length;
    return {cur,history,trades,dd,profit:phases.reduce((s,x)=>s+x.cash,0)-1,
      first:a[begin+1]?.[0],end:a[last][3]+1,price:a[last][2],used:a.length,
      possible:Math.max(0,last-h-begin+1),count,wins,rate:count?wins/count:null,
      mean:count?(gain-loss)/count:null, median:count?(nets[Math.floor(count/2)]+nets[Math.floor((count-1)/2)])/2:null,
      best:nets[count-1],worst:nets[0],factor:loss?gain/loss:null};
  }
  const fmt=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('es-AR',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  const pct=x=>Number.isFinite(x)?fmt(100*x)+' %':'—';
  const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
  const hue=x=>x>0?'#00735d':x<0?'#b63742':'#64748b';
  const safe=x=>String(x).replace(/[^a-zA-Z0-9_.-]/g,'');
  function graph(values,u,offset,center){
    const bars=offset!=null, m=Math.max(u,...values.map(Math.abs))*1.15;
    const y=x=>99-80*x/m, dx=582/values.length;
    let s='<svg viewBox="0 0 640 202" role="img" aria-label="'+(bars?'Giro por longitud':'Giro central en el tiempo')+'">';
    s+='<rect x="48" y="'+y(u)+'" width="582" height="'+(y(-u)-y(u))+'" fill="#e6edf5"/>';
    for(const v of [u,-u])s+='<path d="M48 '+y(v)+'h582" stroke="#8395ab" stroke-dasharray="4 4"/><text x="44" text-anchor="end" y="'+(y(v)+4)+'">'+fmt(v,1)+'</text>';
    s+='<path d="M48 99h582" stroke="#9aa8bb"/>';
    const x=i=>48+(i+.5)*dx;
    if(!bars)s+='<polyline fill="none" stroke="#245d99" stroke-width="2" points="'+values.map((v,i)=>x(i)+','+y(v)).join(' ')+'"/>';
    values.forEach((v,i)=>{
      const color=hue(Math.abs(v)>=u?v:0);
      const mark=bars?'<rect x="'+(x(i)-dx*.32)+'" y="'+Math.min(99,y(v))+'" width="'+dx*.64+'" height="'+Math.max(1,Math.abs(99-y(v)))+'" rx="2" fill="'+color+'" '+(i===center?'stroke="#10273d" stroke-width="2"':'')+'/>':'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.3" fill="'+color+'"/>';
      s+='<g><title>'+fmt(v)+'</title>'+mark+'</g>';
      if(bars&&(values.length<19||i%5===0||i===center))s+='<text x="'+x(i)+'" y="197" text-anchor="middle">'+(offset+i)+'</text>';
    });
    return s+(bars?'':'<text x="48" y="197">Anterior</text><text x="630" y="197" text-anchor="end">Último cierre</text>')+'</svg>';
  }
  function save(rows,name){
    const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  function run(data,meta,root,activate){
    const rows=closed(data,meta.fecha),pair=safe(meta.par),tf=safe(meta.intervalo),market=safe(meta.mercadoATG).toUpperCase();
    const fields={w:['Memoria central',2,500,1],r:['Radio',0,25,1],u:['Umbral ±',.01,100,.01],h:['Salida en velas',1,250,1],f:['Comisión por lado (%)',0,5,.001],n:['Máximo de velas',3,1000,1],b:['Casos a evaluar',1,1000,1]};
    function render(p,initial=false){
      const q=analyze(rows,p), {cur:c,count:L}=q,N=c.g.length,base=c.g[p.r];
      const dir=labels[c.dir+1], strength=Math.abs(c.v)/N;
      const opened=initial?[]:Array.from(root.querySelectorAll('details')).map(x=>x.open);
      if(initial) activate();
      const card=(label,value,note,color='#162e46')=>'<div><small>'+label+'</small><strong style="color:'+color+'">'+value+'</strong><span>'+note+'</span></div>';
      const grid=items=>'<div class="atg-grid">'+items.join('')+'</div>';
      const block=(title,body)=>'<details><summary>'+title+'</summary><div>'+body+'</div></details>';
      const no=c.dir===0?'Predominio neutral. Sin dirección para simular.':!L?'Sin coincidencias resueltas.':'';
      const warning='Simulación lineal 1× sobre precios '+market+'. Sin financiación, deslizamiento ni liquidaciones. Los casos se superponen.';
      root.innerHTML='<section class="atg"><header><div><small>ATG &nbsp; / &nbsp; GIRO Y COBERTURA</small><h2>'+pair+' · '+tf+'</h2></div><div>'+market+' · '+q.used+' velas cerradas<br>Hasta '+stamp(q.end)+' UTC</div></header>'+
      grid([card('Último cierre',q.price.toLocaleString('es-AR',{maximumSignificantDigits:10}),'Precio del par'),
        card('Predominio',dir,c.up+' alcistas · '+c.down+' bajistas · '+(N-c.up-c.down)+' neutrales',hue(c.dir)),
        card('Giro central',fmt(base),p.w+' retornos · umbral ±'+fmt(p.u),hue(Math.abs(base)>=p.u?base:0)),
        card('Cobertura neta',pct(strength),'Diferencia de votos · '+Math.abs(c.v)+' de '+N),
        card('Favorables',pct(q.rate),L?q.wins+' de '+L+' casos netos':'Sin muestra'),
        card('Media histórica neta',pct(q.mean),'Por operación · '+p.h+' velas')])+
      '<p class="atg-note">'+(no||'Coincidencias de dirección y cobertura exactas · '+L+' de '+q.possible+' oportunidades.')+' La cobertura mide concordancia entre ventanas. La frecuencia histórica no predice el próximo resultado.</p>'+
      block('Geometría','<h3>Giro por memoria · '+(p.w-p.r)+' a '+(p.w+p.r)+'</h3>La barra con contorno indica la memoria central. La banda gris marca la zona neutral.'+graph(c.g,p.u,p.w-p.r,p.r)+
        '<p>'+c.g.map((v,i)=>'<span class="atg-chip">'+(p.w-p.r+i)+' · '+fmt(v)+'</span>').join('')+'</p><h3>Últimos '+q.history.length+' giros centrales</h3>'+graph(q.history.map(x=>x.g[p.r]),p.u)+
        '<p>Eficiencia direccional central · '+fmt(c.E)+' % del recorrido absoluto en logaritmos.</p>')+
      block('Antecedentes estadísticos',no||('<p>'+stamp(q.first)+' a '+stamp(q.end)+' UTC · '+q.possible+' oportunidades · '+L+' coincidencias</p>'+
        grid([card('Mediana',pct(q.median),'Neta'),card('Mejor caso',pct(q.best),'Neto'),card('Peor caso',pct(q.worst),'Neto')])+
        '<p>Entrada en la apertura siguiente y salida al cierre de '+p.h+' velas. Comisión de '+fmt(p.f,3)+' % por lado. Una operación favorable termina con ganancia neta.</p>'))+
      block('Riesgos',(L?grid([card('Factor de beneficio',fmt(q.factor),'Ganancias / pérdidas absolutas'),card('Caída máxima',pct(q.dd),'Desde un máximo de capital'),card('Retorno acumulado',pct(q.profit),p.h+' subcuentas escalonadas')]):'')+
        '<p>'+warning+' La caída se valora al cierre de cada vela. Un factor vacío indica ausencia de pérdidas o de casos. La simulación reconstruye el patrón actual sobre la historia disponible.</p>')+
      block('Parámetros','<form class="atg-form">'+Object.entries(fields).map(([k,[label,min,max,step]])=>'<label>'+label+'<input required type="number" name="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+p[k]+'"></label>').join('')+
        '<button>Recalcular</button><button type="button" data-reset>Restablecer</button></form><p role="alert"></p>Se recalcula sobre la consulta actual. Para actualizar precios, consultá de nuevo.')+
      block('Fundamento matemático','<p>Para W retornos logarítmicos xᵢ ordenados del más antiguo al último, i desde 0 hasta W−1, V = Σ|xᵢ|.</p><p>Giro = 100 Σ(2i−W+1)xᵢ / [(W−1)V]. Eficiencia = 100 Σxᵢ / V. Si V es cero ambos valen cero.</p><p>Desde +'+p.u+' el voto es +1, hasta −'+p.u+' es −1. El resto vale 0. El signo de la suma define el predominio y su magnitud dividida por '+N+' define la cobertura. La unanimidad requiere todos los votos iguales y activos.</p>')+
      block('Exportar resultados','<button data-report>Reporte CSV</button> <button data-trades '+(L?'':'disabled')+'>Operaciones CSV</button><p>Fechas UTC y porcentajes en unidades de 0 a 100 para cobertura y frecuencia.</p>')+'</section>';
      root.querySelectorAll('details').forEach((d,i)=>d.open=!!opened[i]);
      const form=root.querySelector('.atg-form');
      form.onsubmit=e=>{
        e.preventDefault();
        try{render(Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,+v])));}
        catch(err){form.nextElementSibling.textContent=err.message;}
      };
      form.querySelector('[data-reset]').onclick=()=>render(defaults);
      const file='ATG_'+pair+'_'+tf+'_'+q.end;
      root.querySelector('[data-report]').onclick=()=>save([['Par',pair],['Mercado',market],['TF',tf],['Hasta UTC',stamp(q.end)],['Velas usadas',q.used],
        ...Object.keys(fields).map(k=>[fields[k][0],p[k]]),['Cierre',q.price],['Predominio',dir],['Cobertura %',100*strength],['Giro',base],['Eficiencia %',c.E],
        ['Oportunidades',q.possible],['Casos',L],['Favorables',q.wins],['Factor',q.factor],
        ...['rate','mean','median','best','worst','dd','profit'].map((key,i)=>[['Favorables','Media','Mediana','Mejor','Peor','Caída máxima','Retorno'][i]+' %',L?q[key]*100:'']),
        ['Memoria','Giro'],...c.g.map((g,i)=>[p.w-p.r+i,g]),['Cierre UTC','Giro central'],...q.history.map(x=>[stamp(rows[rows.length-q.used+x.t][3]+1),x.g[p.r]])],file);
      root.querySelector('[data-trades]').onclick=()=>save([['Entrada UTC','Salida UTC','Dirección','Entrada','Cierre','Neto %'],...q.trades.map(x=>[stamp(x.entry),stamp(x.exit),dir,x.o,x.close,x.net*100])],file+'_operaciones');
    }
    render(defaults,true);
  }
  return {run,closed,analyze,defaults};
})();
if(typeof window!=='undefined')window.ATG=ATG;
if(typeof module!=='undefined')module.exports=ATG;
