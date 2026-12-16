:root { font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #18302b; background: #edf3ef; font-synthesis: none; }
* { box-sizing: border-box; } body { margin: 0; min-width: 320px; } button, input, select, textarea { font: inherit; }
button, .file { border: 0; border-radius: .7rem; padding: .72rem 1rem; background: #176b55; color: white; cursor: pointer; font-weight: 700; }
button:hover, .file:hover { filter: brightness(.94); } .ghost { color: #176b55; background: #e4f0eb; } .danger { color: #9a3434; }
#app { max-width: 1180px; margin: 0 auto; padding: 2rem; } .hero { display: flex; justify-content: space-between; gap: 2rem; align-items: end; padding: 2.5rem; border-radius: 1.4rem; background: linear-gradient(135deg,#173c34,#28745e); color: white; box-shadow: 0 18px 50px #173c3426; }
.hero h1 { font-size: clamp(2.2rem,6vw,4.6rem); margin: .15rem 0; letter-spacing: -.055em; } .hero p { max-width: 650px; opacity: .84; margin-bottom: 0; }
.eyebrow { text-transform: uppercase; letter-spacing: .14em; font-size: .72rem; font-weight: 800; opacity: .72; } .revision { min-width: 100px; padding: 1rem; text-align: center; border: 1px solid #ffffff38; border-radius: 1rem; background: #ffffff12; }
.revision span,.revision small { display: block; opacity: .72; } .revision strong { display: block; font-size: 2rem; }
.summary { display: grid; grid-template-columns: repeat(4,1fr); gap: 1rem; margin: 1.2rem 0; } .summary article,.panel { background: #fff; border: 1px solid #dce7e1; border-radius: 1rem; box-shadow: 0 8px 24px #173c340c; }
.summary article { padding: 1rem 1.2rem; } .summary span { display: block; color: #668078; font-size: .78rem; text-transform: uppercase; letter-spacing: .08em; } .summary strong { font-size: 1.8rem; }
.layout { display: grid; grid-template-columns: minmax(280px,.8fr) minmax(390px,1.4fr); gap: 1.2rem; } .panel { padding: 1.25rem; } .panel-title { display: flex; justify-content: space-between; gap: 1rem; align-items: center; margin-bottom: 1rem; } h2,h3 { margin: 0; }
.filter-group { display: flex; align-items: center; }
label { display: grid; gap: .35rem; color: #526b64; font-size: .82rem; font-weight: 700; } input,select,textarea { width: 100%; border: 1px solid #cbdad3; border-radius: .65rem; padding: .68rem; background: #fbfdfc; color: #18302b; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; margin: .75rem 0; } .errors { color: #a33232; min-height: 1.2rem; } .exchange { display: flex; gap: .6rem; margin-top: .8rem; } .file input { display: none; }
.form-actions { display: flex; gap: 0.5rem; margin-top: 1rem; }
.record { display: flex; justify-content: space-between; gap: 1rem; padding: 1rem 0; border-top: 1px solid #e5ece8; transition: background 0.15s; outline: none; }
.record:first-child { border-top: 0; }
.record h3 { margin-top: .4rem; }
.record p { margin: .3rem 0 0; color: #698078; font-size: .86rem; }
.record.overdue { border-left: 4px solid #a33232; padding-left: 0.75rem; background: #fff8f8; }
.record.critical { border-left: 4px solid #d40000; background: #fff0f0; }
.record.pinned { border-left: 4px solid #c08a00; background: #fffbea; }
.record.selected { background: #f0f7f4; border-left: 4px solid #176b55; padding-left: 0.75rem; }
.record.blocked { opacity: 0.8; }
.record:focus { background: #f8faf9; box-shadow: inset 0 0 0 2px #cbdad3; }
.badge { display: inline-flex; padding: .22rem .5rem; border-radius: 99px; background: #e4f0eb; color: #176b55; font-size: .7rem; font-weight: 800; } .record-actions { display: grid; grid-template-columns: auto 180px; gap: .5rem; align-items: center; text-align: right; }
.record-actions strong { font-size: 1.4rem; }
.week-panel { margin-top: 1.2rem; } .week { display: grid; grid-template-columns: repeat(7,1fr); gap: .65rem; } .day { padding: .8rem; border-radius: .7rem; background: #edf6f2; } .day span,.day small { display: block; } .day strong { display: block; margin: .35rem 0; } .day.over { background: #fff0e3; color: #863f19; } .empty { color: #70877f; padding: 2rem; text-align: center; }
.text-danger { color: #a33232; }
.category-panel { margin-top: 1.2rem; }
.category-row { display: grid; grid-template-columns: minmax(120px, 1fr) 1fr auto; gap: .75rem; align-items: center; padding: .55rem 0; border-top: 1px solid #e5ece8; }
.category-row:first-of-type { border-top: 0; }
.category-bar { height: .6rem; border-radius: 99px; background: #e5ece8; overflow: hidden; }
.category-bar span { display: block; height: 100%; border-radius: inherit; background: #176b55; }
@media (max-width: 820px) { #app { padding: 1rem; } .layout { grid-template-columns: 1fr; } .summary { grid-template-columns: 1fr 1fr; } .week { grid-template-columns: repeat(2,1fr); } .hero { align-items: start; } .filter-group { flex-direction: column; align-items: stretch; gap: 0.5rem; } #search { margin-right: 0 !important; } }