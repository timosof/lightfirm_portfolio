
var mainImg=document.getElementById('mainImage');
var lightbox=document.getElementById('lightbox');
var lightboxImg=document.getElementById('lightboxImg');
var closeBtn=document.getElementById('lightboxClose');
if(mainImg){
  mainImg.addEventListener('click',function(){
    lightboxImg.src=this.src;
    lightbox.style.display='flex';
    document.body.style.overflow='hidden';
  });
}
function closeLightbox(){
  lightbox.style.display='none';
  document.body.style.overflow='';
}
if(closeBtn){closeBtn.addEventListener('click',closeLightbox);}
if(lightbox){
  lightbox.addEventListener('click',function(e){
    if(e.target===lightbox || e.target===lightboxImg){closeLightbox();}
  });
}

var allData=[],filteredData=[],headers=[],numericCols=[],categoricalCols=[],dateCol=null;
window.numericCols=numericCols; window.categoricalCols=categoricalCols;
var chart1=null,chart2=null,chart3=null;

function setStatus(msg,isError){
  var el=document.getElementById('status');
  if(!el) return;
  el.textContent=msg;
  el.style.color=isError ? '#ff4444' : '#00ff88';
  el.style.background=isError ? '#2a1111' : '#111';
  console.log('[Dashboard] '+msg);
}

function isMoneyColumn(colName){
  var low=colName.toLowerCase();
  return low.match(/revenue|profit|sales|amount|total|income|salary|cost|spend|price|value|expense|gross/) !== null;
}

function getQuarterFromDate(raw){
  try{
    var d=null;
    if(!isNaN(raw)){
      d=new Date((raw-25569)*86400*1000);
    }else{
      d=new Date(raw);
    }
    if(isNaN(d.getTime())) return 'Unknown';
    var m=d.getMonth();
    if(m<=2) return 'Q1';
    if(m<=5) return 'Q2';
    if(m<=8) return 'Q3';
    return 'Q4';
  }catch(e){return 'Unknown';}
}

async function loadDashboard(){
  var dataDiv=document.getElementById('pageData');
  if(!dataDiv){setStatus('No data div',true);return;}
  var url=(dataDiv.getAttribute('data-dataset-url')||'').trim();
  if(!url){setStatus('No dataset uploaded. Upload Excel in Admin.',true);return;}
  setStatus('Fetching Excel...');
  try{
    var res=await fetch(url);
    if(!res.ok) throw new Error('Fetch failed '+res.status);
    var blob=await res.blob();
    setStatus('Parsing '+Math.round(blob.size/1024)+'KB...');
    var buf=await blob.arrayBuffer();
    var wb=XLSX.read(buf,{type:'array'});
    var sheet=wb.Sheets[wb.SheetNames[0]];
    var json=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
    if(json.length<2) throw new Error('Excel empty');
    headers=json[0].map(function(h){return String(h).trim();});
    var rows=json.slice(1).filter(function(r){return r.join('').trim()!=='';}).map(function(r){
      var obj={}; headers.forEach(function(h,i){obj[h]=r[i];}); return obj;
    });
    // Add Quarter column if date exists
    var tempDateCol=null;
    for(var i=0;i<headers.length;i++){
      var hl=headers[i].toLowerCase();
      if(hl.indexOf('date')>-1 || hl.indexOf('order date')>-1){tempDateCol=headers[i]; break;}
    }
    dateCol=tempDateCol;
    if(dateCol){
      rows.forEach(function(r){r['_Quarter']=getQuarterFromDate(r[dateCol]);});
      if(headers.indexOf('_Quarter')===-1) headers.push('_Quarter');
    }
    allData=rows;
    document.getElementById('filterBar').style.display='flex';
    analyzeColumns();
    buildAdaptiveUI();
    applyFilters();
    renderTable(allData);
    setStatus('Loaded '+allData.length+' rows. Dashboard ready! Filters = Excel slicers');
  }catch(err){
    setStatus('Error: '+err.message,true);
    console.error(err);
  }
}

function analyzeColumns(){
  numericCols=[]; categoricalCols=[];
  headers.forEach(function(h){
    if(h==='_Quarter'){categoricalCols.push({name:h,values:['Q1','Q2','Q3','Q4']}); return;}
    var sample=allData.slice(0,20).map(function(r){return r[h];}).filter(function(v){return v!==''&&v!=null;});
    var numCount=sample.filter(function(v){return !isNaN(parseFloat(v));}).length;
    if(numCount>sample.length*0.6){
      numericCols.push(h);
    }else{
      var uniqSet={}; var uniqArr=[];
      allData.forEach(function(r){var v=r[h]; if(v!==''&&v!=null&&!uniqSet[v]){uniqSet[v]=true; uniqArr.push(v);}});
      if(uniqArr.length>1 && uniqArr.length<50 && h.toLowerCase().indexOf('id')===-1){
        categoricalCols.push({name:h,values:uniqArr});
      }
    }
  });
  window.numericCols=numericCols; window.categoricalCols=categoricalCols;
  // Update mobile tags
  var box=document.getElementById('autoDetectBox');
  var numericTags=document.getElementById('numericTags');
  var filterTags=document.getElementById('filterTags');
  if(box){box.style.display='flex';}
  if(numericTags){numericTags.innerHTML=''; numericCols.slice(0,4).forEach(function(col){var s=document.createElement('span'); s.className='auto-detect-tag numeric'; s.textContent='📊 '+col; numericTags.appendChild(s);});}
  if(filterTags){filterTags.innerHTML=''; categoricalCols.slice(0,5).forEach(function(c){var name=c.name==='_Quarter'?'Quarter':c.name; var s=document.createElement('span'); s.className='auto-detect-tag filter'; s.textContent='🔍 '+name; filterTags.appendChild(s);});}
  var infoEl=document.getElementById('adaptiveInfo');
  if(infoEl){
    infoEl.textContent='Detected '+numericCols.length+' numeric | '+categoricalCols.length+' filters | Date: '+(dateCol||'none')+' + Q1-Q4 auto-added';
  }
}

function buildAdaptiveUI(){
  var bar=document.getElementById('filterBar'); bar.innerHTML='';
  // Put Quarter first if exists
  categoricalCols.sort(function(a,b){
    if(a.name==='_Quarter') return -1;
    if(b.name==='_Quarter') return 1;
    return 0;
  });
  categoricalCols.slice(0,6).forEach(function(col){
    var sel=document.createElement('select');
    sel.id='filter_'+col.name.replace(/\W/g,'_');
    sel.setAttribute('data-col',col.name);
    sel.style.cssText='background:#0a0a12;color:#fff;border:1px solid #333;padding:8px 12px;border-radius:8px;min-width:130px';
    var label=col.name==='_Quarter' ? 'Quarter' : col.name;
    var opt=document.createElement('option'); opt.value=''; opt.textContent='All '+label; sel.appendChild(opt);
    col.values.sort().slice(0,40).forEach(function(v){
      var o=document.createElement('option'); o.value=v; o.textContent=String(v).substring(0,30); sel.appendChild(o);
    });
    sel.addEventListener('change',applyFilters);
    bar.appendChild(sel);
  });
  var clear=document.createElement('button');
  clear.textContent='Clear';
  clear.style.cssText='background:#222;color:#fff;border:1px solid #333;padding:8px 16px;border-radius:8px;cursor:pointer';
  clear.onclick=function(){bar.querySelectorAll('select').forEach(function(s){s.value='';}); applyFilters();};
  bar.appendChild(clear);

  var kpiGrid=document.getElementById('kpiGrid'); kpiGrid.innerHTML='';
  var colsToShow=numericCols.slice(0,4);
  if(colsToShow.length===0) colsToShow=headers.slice(0,4);
  colsToShow.forEach(function(col){
    if(col==='_Quarter') return;
    var card=document.createElement('div');
    card.style.cssText='background:#111;border:1px solid #222;border-radius:12px;padding:18px;text-align:center';
    var safeId=col.replace(/\W/g,'_');
    var isMoney=isMoneyColumn(col);
    card.innerHTML='<h4 style="color:#888;font-size:11px;text-transform:uppercase">'+col+'</h4><p id="kpi_'+safeId+'" data-col="'+col+'" data-money="'+isMoney+'" style="color:#fff;font-size:22px;font-weight:800;margin-top:6px">0</p>';
    kpiGrid.appendChild(card);
  });
}

function applyFilters(){
  var filters=document.querySelectorAll('#filterBar select');
  filteredData=allData.filter(function(row){
    for(var i=0;i<filters.length;i++){
      var col=filters[i].getAttribute('data-col');
      var val=filters[i].value;
      if(val && String(row[col])!==String(val)) return false;
    }
    return true;
  });
  updateKPIs();
  updateCharts();
}

function updateKPIs(){
  document.querySelectorAll('#kpiGrid p').forEach(function(el){
    var col=el.getAttribute('data-col');
    var isMoney=el.getAttribute('data-money')==='true';
    var sum=0; var count=0;
    filteredData.forEach(function(r){
      var v=parseFloat(r[col]);
      if(!isNaN(v)){sum+=v; count++;}
    });
    var isAvg=col.toLowerCase().indexOf('avg')>-1 || (col.toLowerCase().indexOf('price')>-1 && col.toLowerCase().indexOf('total')===-1);
    var num=isAvg && count>0 ? (sum/count) : sum;
    var display=isAvg ? num.toFixed(2) : num.toLocaleString(undefined,{maximumFractionDigits:0});
    if(isMoney){
      display='NGN '+display;
    }
    el.textContent=display;
  });
}

function updateCharts(){
  if(filteredData.length===0) return;
  var cat1=categoricalCols[0] ? categoricalCols[0].name : headers[0];
  if(cat1==='_Quarter' && categoricalCols[1]) cat1=categoricalCols[1].name;
  var num1=numericCols[0] || headers[1] || headers[0];
  var group1={};
  filteredData.forEach(function(r){
    var k=r[cat1]||'Unknown'; var v=parseFloat(r[num1]||0)||0; group1[k]=(group1[k]||0)+v;
  });
  var labels1=Object.keys(group1).slice(0,12);
  var data1=labels1.map(function(k){return group1[k];});
  if(chart1) chart1.destroy();
  var ctx1=document.getElementById('chart1');
  if(ctx1){
    chart1=new Chart(ctx1,{
      type:'bar',
      data:{labels:labels1,datasets:[{label:num1+' by '+cat1,data:data1,backgroundColor:'#00ff88'}]},
      options:{responsive:true,plugins:{title:{display:true,text:num1+' by '+cat1}}}
    });
  }

  var cat2=categoricalCols[1] ? categoricalCols[1].name : cat1;
  if(cat2==='_Quarter' && categoricalCols[2]) cat2=categoricalCols[2].name;
  var num2=numericCols[1] || num1;
  var group2={};
  filteredData.forEach(function(r){
    var k=r[cat2]||'Unknown'; var v=parseFloat(r[num2]||0)||0; group2[k]=(group2[k]||0)+v;
  });
  var sorted2=Object.entries(group2).sort(function(a,b){return b[1]-a[1];}).slice(0,5);
  if(chart2) chart2.destroy();
  var ctx2=document.getElementById('chart2');
  if(ctx2){
    chart2=new Chart(ctx2,{
      type:'bar',
      data:{labels:sorted2.map(function(p){return p[0];}),datasets:[{label:num2,data:sorted2.map(function(p){return p[1];}),backgroundColor:'#22c55e'}]},
      options:{indexAxis:'y',responsive:true,plugins:{title:{display:true,text:'Top 5 '+cat2}}}
    });
  }

  var trendLabels=[],trendData=[];
  if(dateCol){
    var byQuarter={Q1:0,Q2:0,Q3:0,Q4:0};
    filteredData.forEach(function(r){
      var q=r['_Quarter']||'Unknown';
      var v=parseFloat(r[num1]||0)||0;
      if(byQuarter.hasOwnProperty(q)) byQuarter[q]+=v;
    });
    trendLabels=['Q1','Q2','Q3','Q4'];
    trendData=trendLabels.map(function(q){return byQuarter[q];});
  }else{
    trendLabels=labels1; trendData=data1;
  }
  if(chart3) chart3.destroy();
  var ctx3=document.getElementById('chart3');
  if(ctx3){
    chart3=new Chart(ctx3,{
      type:'line',
      data:{labels:trendLabels,datasets:[{label:num1+' Trend',data:trendData,borderColor:'#3b82f6',backgroundColor:'transparent',tension:0.3}]},
      options:{responsive:true,plugins:{title:{display:true,text:num1+' by Quarter'}}}
    });
  }
}

function renderTable(data){
  var container=document.getElementById('liveData');
  if(!container || !data.length) return;
  var html='<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>';
  headers.forEach(function(h){if(h!=='_Quarter') html+='<th style="border:1px solid #222;padding:6px;background:#151525;position:sticky;top:0">'+h+'</th>';});
  html+='</tr></thead><tbody>';
  data.slice(0,100).forEach(function(row){
    html+='<tr>';
    headers.forEach(function(h){
      if(h==='_Quarter') return;
      html+='<td style="border:1px solid #222;padding:6px">'+(row[h]!==undefined?row[h]:'')+'</td>';
    });
    html+='</tr>';
  });
  html+='</tbody></table>';
  container.innerHTML=html;
}

loadDashboard();
