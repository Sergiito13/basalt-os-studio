export const physicalLabScript = `
const vscode = acquireVsCodeApi();
const checks = [...document.querySelectorAll('[data-check]')];
const binding = document.getElementById('binding');
const link = document.getElementById('link');
link?.addEventListener('click', () => vscode.postMessage({type:'linkCandidate'}));
const summary = document.getElementById('summary');
const reset = document.getElementById('reset');
const exportButton = document.getElementById('export');
for (const card of checks) {
  const select = card.querySelector('select');
  const record = card.querySelector('button');
  record.addEventListener('click', () => vscode.postMessage({type:'record', check:card.dataset.check, observation:select.value}));
}
reset.addEventListener('click', () => vscode.postMessage({type:'reset'}));
exportButton.addEventListener('click', () => vscode.postMessage({type:'export'}));
window.addEventListener('message', ({data}) => {
  if (!data || data.type !== 'state') return;
  summary.textContent = data.summary;
  if(binding) binding.textContent = data.binding;
  for (const card of checks) {
    const row = data.rows.find(item => item.check === card.dataset.check);
    if (!row) continue;
    card.querySelector('select').value = row.id;
    card.querySelector('.status').textContent = row.statusLabel;
    card.querySelector('.status').dataset.status = row.status;
    card.querySelector('.evidence').textContent = row.note;
  }
});
vscode.postMessage({type:'ready'});
`;
