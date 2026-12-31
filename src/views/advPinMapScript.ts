export const advPinMapScript = `
const byId=id=>document.getElementById(id);
const buttons=[...document.querySelectorAll('[data-select-gpio]')];
const rows=[...document.querySelectorAll('[data-row-gpio]')];
let selected=8;
function check(){
  const role=byId('assignment').value;
  const result=model.assessments[selected][role];
  const internalI2c=(selected===8&&role==='i2c-sda')||(selected===9&&role==='i2c-scl');
  byId('address-control').hidden=!internalI2c;
  let state=result.state, message=result.message;
  if(internalI2c){
    const value=byId('address').value.trim().toLowerCase();
    const addr=model.addresses[value]||model.addressInvalid;
    if(addr.state==='conflict'||addr.state==='review')state=addr.state;
    message+=' '+addr.message;
  }
  byId('assessment').dataset.state=state;
  byId('assessment-label').textContent=model.assessmentLabels[state];
  byId('assessment-text').textContent=message;
}
function choose(gpio){
  const pin=model.pins.find(row=>row.gpio===gpio);
  if(!pin)return;
  selected=gpio;
  for(const button of buttons)button.setAttribute('aria-pressed',String(Number(button.dataset.selectGpio)===gpio));
  byId('selected-gpio').textContent='GPIO'+gpio;
  byId('selected-status').textContent=model.statusLabels[pin.status];
  byId('selected-status').dataset.status=pin.status;
  byId('selected-signal').textContent=pin.signal;
  byId('selected-exposure').textContent=pin.contacts;
  byId('selected-firmware').textContent=model.firmwareLabels[pin.firmware];
  byId('selected-notes').textContent=pin.notes;
  byId('selected-source').textContent=pin.source;
  check();
}
function filter(){
  const query=byId('search').value.trim().toLowerCase();
  const exact=/^(?:gpio|g)?(\\d{1,2})$/.exec(query);
  const status=byId('status-filter').value, exposure=byId('exposure-filter').value;
  let shown=0;
  for(const row of rows){
    const pin=model.pins.find(p=>p.gpio===Number(row.dataset.rowGpio));
    const visible=(status==='all'||pin.status===status)&&(exposure==='all'||pin.external===(exposure==='external'))&&(exact?pin.gpio===Number(exact[1]):pin.search.includes(query));
    row.hidden=!visible;
    if(visible)shown++;
  }
  byId('result-count').textContent=shown+' / '+rows.length+' GPIO signals';
  byId('empty').hidden=shown!==0;
}
for(const button of buttons)button.addEventListener('click',()=>choose(Number(button.dataset.selectGpio)));
for(const id of ['search','status-filter','exposure-filter'])byId(id).addEventListener('input',filter);
byId('assignment').addEventListener('change',check);
byId('address').addEventListener('input',check);
byId('assignment').value='i2c-sda';
 choose(selected);
filter();
`;
