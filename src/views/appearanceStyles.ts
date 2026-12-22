// Original CSS geometry; all skins share the same canvas and key nodes.
export const appearanceStyles = `
  .appearance-picker { display:flex; align-items:center; gap:8px; flex-wrap:wrap; color:var(--vscode-descriptionForeground); font-size:12px; }
  .appearance-picker select { font:inherit; color:var(--vscode-dropdown-foreground); background:var(--vscode-dropdown-background); border:1px solid var(--vscode-dropdown-border,var(--vscode-panel-border)); border-radius:4px; padding:6px 12px; }
  .appearance-picker select:focus-visible { outline:1px solid var(--vscode-focusBorder); outline-offset:2px; }
  .brand > div { display:grid; gap:.3cqw; }
  .brand .brand-classic, .brand .brand-zero, .zero-power { display:none; }
  .device[data-appearance="classic"] { background:linear-gradient(145deg,#eeece6,#c6c7c2); border-color:#e5e3db; border-radius:2.6%; box-shadow:inset 0 0 0 2px #b1b2ac,0 8px 0 #515452,0 18px 28px #0005; }
  .device[data-appearance="classic"] .brand { border-color:#c1bdb5; background:linear-gradient(145deg,#f8f6f0,#deddd6); padding:7%; box-shadow:inset 3px 3px 0 #df8b55; }
  .device[data-appearance="classic"] .brand-adv { display:none; }
  .device[data-appearance="classic"] .brand-classic { display:grid; }
  .brand-classic b { font-size:5.5cqw; letter-spacing:.25cqw; }
  .brand .brand-classic strong { font-size:2.8cqw; letter-spacing:.15cqw; }
  .device[data-appearance="classic"] .key span { background:#eeeae2; }
  .device[data-appearance="classic"] .key.orange span { background:#ea8950; }
  .device[data-appearance="classic"] .key.blue span { background:#8ab7ce; }
  .device[data-appearance="classic"] .key.green span { background:#8dbda3; }
  .device[data-appearance="zero"] { background:linear-gradient(150deg,#8b929780,#272d33bd),repeating-linear-gradient(90deg,transparent 0 16px,#79858c22 16px 18px); border-color:#838a8eb0; color:#edf1f3; border-radius:4%; box-shadow:inset 0 0 0 3px #cbd4d533,inset 0 0 0 8px #11191d38,0 8px 0 #303436b8,0 18px 30px #0007; }
  .device[data-appearance="zero"] .top { grid-template-columns:16% 66% 14%; align-items:center; }
  .device[data-appearance="zero"] .brand { background:#111920; border:1px solid #6c8492; border-radius:10%; padding:8%; color:#f0f3f5; box-shadow:inset 0 0 0 2px #151b20; }
  .device[data-appearance="zero"] .brand-adv { display:none; }
  .device[data-appearance="zero"] .brand-zero { display:grid; }
  .brand .brand-zero span { font-size:1.55cqw; letter-spacing:.08cqw; }
  .brand .brand-zero strong { font-size:3.85cqw; letter-spacing:.15cqw; }
  .brand .brand-zero small { color:#8ec4d9; font-size:1.25cqw; }
  .device[data-appearance="zero"] .display { border-color:#1f2429; box-shadow:0 0 0 2px #b9c9cc40; border-radius:3%; }
  .device[data-appearance="zero"] .module { grid-template-columns:1fr; border:none; background:#151b20d9; border-radius:7%; aspect-ratio:auto; padding:8%; }
  .device[data-appearance="zero"] .stamp-detail { display:none; }
  .device[data-appearance="zero"] .zero-power { display:grid; gap:.7cqw; text-align:center; font-size:1.55cqw; color:#f1f3f5; }
  .zero-power b { font-size:1.7cqw; }
  .zero-power i { display:block; height:2.4cqw; border-radius:40%; border:1px solid #6e7880; background:linear-gradient(90deg,#d9e3e7 0 44%,#343f47 44% 100%); box-shadow:0 1px 3px #0008; }
  .zero-power small { color:#7bbfa0; }
  .device[data-appearance="zero"] .key-row { background:#161b1fbd; border-radius:.6cqw; padding:.3cqw; }
  .device[data-appearance="zero"] .key { color:#f1f3f5; }
  .device[data-appearance="zero"] .key span { background:#11171ad9; color:#ecf0f2; border-radius:.5cqw; }
  .device[data-appearance="zero"] .key.orange span { background:#ef7f38; color:#191919; }
  .device[data-appearance="zero"] .key.blue span { background:#73afd0; color:#191919; }
  .device[data-appearance="zero"] .key.green span { background:#72d0ae; color:#191919; }
  .device[data-appearance="zero"] .key i { background:linear-gradient(#363c40,#11171c); border:1px solid #4d555b; border-radius:38%; box-shadow:0 2px 3px #0008; }
  .device[data-appearance="screen"] { max-width:720px; padding:0; border:0; background:transparent; box-shadow:none; border-radius:0; }
  .device[data-appearance="screen"] .top { display:block; padding:0; }
  .device[data-appearance="screen"] .brand, .device[data-appearance="screen"] .module, .device[data-appearance="screen"] .keyboard { display:none; }
  .device[data-appearance="screen"] .display { border:2px solid var(--vscode-panel-border,#464c51); border-radius:6px; box-shadow:0 12px 25px #0004; }
  .skin-note { text-align:center; color:var(--vscode-descriptionForeground); font-size:12px; margin:4px 0 18px; }
`;
