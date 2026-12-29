export function serialAnalyzerHtml(nonce: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
  *{box-sizing:border-box} body{margin:0;padding:24px;color:var(--vscode-editor-foreground);background:var(--vscode-editor-background);font:var(--vscode-font-size) var(--vscode-font-family)}
  main{max-width:1100px;margin:auto} h1{font-size:25px;margin:0 0 8px} .muted{color:var(--vscode-descriptionForeground)}
  .notice{border-left:3px solid var(--vscode-focusBorder);background:var(--vscode-editorWidget-background);padding:12px;margin:16px 0}
  .toolbar,.query{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:16px 0}
  button,input,select{font:inherit;padding:8px 12px;border:1px solid var(--vscode-input-border,var(--vscode-panel-border));color:var(--vscode-input-foreground);background:var(--vscode-input-background)}
  button{color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground);cursor:pointer} button:disabled{opacity:.5;cursor:default}
  button.primary{background:var(--vscode-button-background);color:var(--vscode-button-foreground)}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}
  .card{padding:10px;border:1px solid var(--vscode-panel-border);border-radius:4px} .card span{display:block;color:var(--vscode-descriptionForeground)} .card strong{display:block;font-size:23px;margin-top:8px}
  .error{color:var(--vscode-errorForeground)} .warning{color:var(--vscode-editorWarning-foreground)} .boot{color:var(--vscode-charts-blue)}
  #search{flex:1;min-width:160px} #logs{border:1px solid var(--vscode-panel-border);max-height:58vh;overflow:auto}
  .row{padding:8px;display:grid;grid-template-columns:74px minmax(0,1fr);gap:10px;border-bottom:1px solid var(--vscode-panel-border)}
  .tag{font-weight:bold;font-size:12px;align-self:start} .literal{white-space:pre-wrap;overflow-wrap:anywhere;font:var(--vscode-editor-font-size) var(--vscode-editor-font-family);margin:0}
  #empty{padding:16px} #notice-tail{margin:8px 0}
  </style></head><body><main>
  <h1>USB serial · Analyzer</h1><p class="muted">BSST-022 · Local read-only monitor · 115200 baud / 8N1</p>
  <div class="notice"><strong id="source">No session</strong><p id="status">Disconnected</p><p>Live logs may contain sensitive text. RAM-only: no persistence, telemetry, ANSI execution or commands sent to the device. Demo is synthetic and never opens a port. Review visible text before explicit export.</p></div>
  <div class="toolbar"><button id="demo" class="primary">Start synthetic demo</button><button id="connect">Connect USB serial (read-only)</button><button id="disconnect">Disconnect</button><button id="clear">Clear visible session</button><button id="export">Export shown lines (.txt)</button></div>
  <section class="cards" aria-label="Retained line counts">
    <div class="card"><span>Boot markers</span><strong id="count-boot" class="boot">0</strong></div>
    <div class="card"><span>Explicit errors</span><strong id="count-error" class="error">0</strong></div>
    <div class="card"><span>Explicit warnings</span><strong id="count-warning" class="warning">0</strong></div>
    <div class="card"><span>Explicit info</span><strong id="count-info">0</strong></div>
    <div class="card"><span>Unclassified</span><strong id="count-other">0</strong></div>
    <div class="card"><span>Partial / shortened</span><strong id="count-partial">0</strong></div>
  </section>
  <div class="query"><label for="filter">Show</label><select id="filter"><option value="all">All lines</option><option value="boot">Boot</option><option value="error">Errors</option><option value="warning">Warnings</option><option value="info">Info</option><option value="other">Unclassified</option><option value="partial">Partial / shortened</option></select><label for="search">Search</label><input id="search" type="search" maxlength="128" placeholder="Literal, case-insensitive search" autocomplete="off"></div>
  <p id="notice-tail" class="muted">Only retained lines are counted. Severity uses explicit prefixes, never guesses from message wording.</p>
  <p class="muted" id="matches" aria-live="polite">0 shown / 0 retained</p>
  <div id="logs" aria-label="Serial lines"><p id="empty">Start the synthetic demo or explicitly select your local COM port.</p></div>
  <script nonce="${nonce}">
  const api=acquireVsCodeApi(), $=id=>document.getElementById(id);
  const categories=['boot','error','warning','info','other','partial'];
  for(const type of ['demo','connect','disconnect','clear','export'])$(type).onclick=()=>api.postMessage({type});
  let timer;
  function query(){clearTimeout(timer);timer=setTimeout(()=>api.postMessage({type:'query',filter:$('filter').value,search:$('search').value}),100)}
  $('filter').onchange=query;$('search').oninput=query;
  window.addEventListener('message',event=>{
    const v=event.data;if(v?.type!=='view')return;
    $('source').textContent=v.source==='demo'?'SYNTHETIC DEMO — no port opened':v.source==='live'?'LOCAL LIVE SESSION — receive only':'No session';
    $('status').textContent=v.status;
    for(const category of categories)$('count-'+category).textContent=String(v.counts[category]);
    $('matches').textContent=v.rows.length+' shown / '+v.retained+' retained';
    $('notice-tail').textContent=(v.omitted?'Older data omitted by the bounded RAM tail. ':'')+'Only retained lines counted. Prefix-based classification; partial and shortened lines are not severity-classified.';
    $('demo').disabled=v.busy;$('connect').disabled=v.busy;$('disconnect').disabled=v.source==='none';
    $('clear').disabled=v.retained===0;$('export').disabled=v.rows.length===0;
    const root=$('logs');const fragment=document.createDocumentFragment();
    if(v.rows.length===0){const empty=document.createElement('p');empty.id='empty';empty.textContent='No matching lines.';fragment.append(empty)}
    for(const row of v.rows){
      const line=document.createElement('div');line.className='row';
      const tag=document.createElement('span');tag.className='tag '+row.category;tag.textContent=row.category.toUpperCase();
      const literal=document.createElement('pre');literal.className='literal';literal.textContent=row.text+(row.shortened?' [line shortened]':'');
      line.append(tag,literal);fragment.append(line);
    }
    root.replaceChildren(fragment);
  });
  api.postMessage({type:'ready'});
  </script></main></body></html>`;
}
