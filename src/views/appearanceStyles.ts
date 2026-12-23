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

  /* Original vector front face, proportioned to the manufacturer's 84 × 54 mm case. */
  .device:is([data-appearance="adv"],[data-appearance="classic"]) { padding:1.35%; border:1px solid #d5d6d3; border-radius:2.1%; background:linear-gradient(155deg,#d9dbda,#c7c9c7); box-shadow:inset 0 1px 3px #fff9,inset 0 -2px 4px #8887,0 6px 0 #515556,0 14px 26px #0005; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .top { position:relative; grid-template-columns:22% 31% 12% 30%; gap:1.6%; padding:.2% .2% 2.25%; height:24.5cqw; align-items:start; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .brand { position:relative; border:1px solid #aeb1b0; border-radius:6%; background:#ecedeb; padding:6%; height:19.2cqw; text-align:center; font-weight:400; box-shadow:inset 0 0 0 1px #fff9,0 1px 1px #a0a4a4; align-content:start; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .brand::before { content:""; position:absolute; inset:.6cqw; pointer-events:none; background:linear-gradient(#16b8c5,#16b8c5) left top/1.6cqw .38cqw no-repeat,linear-gradient(#16b8c5,#16b8c5) right top/1.6cqw .38cqw no-repeat,linear-gradient(#16b8c5,#16b8c5) left bottom/1.6cqw .38cqw no-repeat,linear-gradient(#16b8c5,#16b8c5) right bottom/1.6cqw .38cqw no-repeat; }
  .device[data-appearance="classic"] .brand::before { filter:hue-rotate(210deg); }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .brand > div { gap:.15cqw; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .brand strong { font-size:6.5cqw; line-height:1; letter-spacing:.03cqw; }
  .device[data-appearance="classic"] .brand-classic b { font-size:5.7cqw; line-height:1; }
  .device[data-appearance="classic"] .brand .brand-classic strong { font-size:2.9cqw; font-weight:400; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .brand small { margin-top:.7cqw; font-size:1.5cqw; }
  .mic-mark,.emboss,.screw,.mic-slots { display:none; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .mic-mark { display:block; position:absolute; bottom:1.3cqw; left:45%; width:1.3cqw; height:2.2cqw; border-radius:.8cqw; background:#ec6b2a; box-shadow:0 .6cqw 0 -.3cqw #202426; }
  .device[data-appearance="classic"] .mic-mark { background:#36add1; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .display { margin-top:1.5cqw; border:.32cqw solid #343737; border-radius:1.1%; box-shadow:0 0 0 .45cqw #acafac; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .emboss { display:block; color:#bfc2c0; font-size:7.5cqw; font-weight:650; letter-spacing:-.7cqw; margin-top:.5cqw; text-shadow:1px 1px 1px #f4f5f4,-1px -1px 1px #929895; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .screw { display:grid; place-items:center; position:absolute; top:18.25cqw; width:4.1cqw; height:4.1cqw; border-radius:50%; border:.45cqw solid #a1a5a3; color:#656968; font-size:2.6cqw; background:radial-gradient(circle,#777 0 16%,#c6c7c4 17% 36%,#fff 37% 49%,#909491 50% 77%,#d8dcda 78%); text-shadow:0 1px #fff; line-height:1; }
  .screw-left { left:13%; } .screw-right { left:64%; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .mic-slots { display:block; position:absolute; top:19.5cqw; left:8.2%; width:.46cqw; height:2.2cqw; border-radius:1cqw; background:#292d2b; box-shadow:1.35cqw 0 #292d2b; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .module { height:22.3cqw; aspect-ratio:auto; border:.72cqw solid #232827; border-radius:6%; padding:.3cqw; display:grid; grid-template-columns:23% 1fr; gap:.3cqw; align-items:stretch; background:#f3f4f0; box-shadow:1px 2px 2px #646966; }
  .stamp-print,.stamp-classic { display:none; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .module > strong { font-size:2.55cqw; letter-spacing:-.13cqw; color:#222; align-self:center; }
  .module strong em { color:#d3312c; font-weight:800; font-style:normal; }
  .device[data-appearance="classic"] .stamp-adv { display:none; }
  .device[data-appearance="classic"] .stamp-classic { display:inline; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .module small.stamp-detail { display:none; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .stamp-print { display:grid; grid-template-columns:1fr 1fr; grid-template-rows:repeat(4,1fr); align-items:center; font-size:1.25cqw; font-weight:700; gap:.18cqw; color:#404c51; text-align:center; overflow:hidden; }
  .stamp-print b { font-size:1.6cqw; background:#246f81; color:white; border-radius:.3cqw; }
  .stamp-print em { font-style:normal; color:#147eac; }
  .stamp-print small { font-size:1.05cqw; color:#d83d3d; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .pins { grid-template-columns:repeat(10,minmax(0,1fr)); gap:.08cqw; align-items:center; }
  .pins i { color:#143f50; font-size:.8cqw; font-style:normal; display:grid; place-items:center; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .keyboard { padding:0 .1cqw 2.6cqw; gap:.78cqw; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key-row { gap:0; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key { gap:.56cqw; font-family:Arial,sans-serif; font-size:2.6cqw; font-weight:700; opacity:1; border:none; border-radius:0; padding:0; color:#212524; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key .legend { position:relative; display:flex; align-items:center; justify-content:center; gap:.12cqw; padding:.12cqw; height:4.03cqw; line-height:1; border-radius:0; background:linear-gradient(#f5f5f3,#e7e8e5); border-top:1px solid #fff9; border-bottom:1px solid #a8adab; box-shadow:0 .13cqw .25cqw #0002; font-weight:700; overflow:hidden; }
  .key .legend { position:relative; }
  .key .legend b { z-index:1; font-weight:700; }
  .key .legend em { font-style:normal; color:#068cb7; align-self:flex-start; margin-top:.5cqw; font-size:.73em; z-index:1; }
  .key .legend s { text-decoration:none; color:#ee692d; position:absolute; bottom:.02cqw; left:19%; font-size:1.45em; line-height:1; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key:first-child .legend { border-radius:.5cqw 0 0 .5cqw; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key:last-child .legend { border-radius:0 .5cqw .5cqw 0; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key i { width:68%; height:3.05cqw; border-radius:31%; border:1px solid #323634; background:linear-gradient(145deg,#383a39,#242625 55%,#111413); box-shadow:inset 0 0 .3cqw #fff2,0 .25cqw .28cqw #0005; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key.orange .legend { background:#ef642b; color:white; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key.blue .legend { background:#197eab; color:white; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key.green .legend { background:#56caaa; color:#171b1b; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key[data-key="8"] .legend { background:linear-gradient(25deg,#262a29 52%,#ef642b 53%); color:white; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key[data-key="13"] .legend { background:#252827; color:white; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key:is([data-key="8"],[data-key="13"]) em { color:white; font-size:1em; }
  .device:is([data-appearance="adv"],[data-appearance="classic"]) .key:not(:disabled):active i { transform:translateY(.17cqw); box-shadow:inset 0 .15cqw .2cqw #0009; }

  .device .key[aria-pressed=true] i { background:#e57826; box-shadow:inset 0 0 0 .16cqw #ffb05c,0 0 .7cqw #e5782688; }

  .skin-note { text-align:center; color:var(--vscode-descriptionForeground); font-size:12px; margin:4px 0 18px; }
`;
