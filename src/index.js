/**
 * CM99 Gaming — Cloudflare Worker + D1 starter
 * Free-to-play only. No deposits, betting, cash prizes, or withdrawals.
 *
 * Required Worker binding:
 *   DB = your existing D1 database
 *
 * Optional Worker vars/secrets:
 *   ADMIN_EMAIL = email address that should receive admin role on first signup
 *   ADMIN_BOOTSTRAP_KEY = secret used once to create the first admin account
 *
 * Deploy this file as the Worker entry point. On first request, the app creates
 * its own cm99_* tables without changing your existing tables.
 */

const BRAND = "CM99 Gaming";
const PROVIDERS = ["JILI", "SPRIBE", "PG", "JDB"];

const schema = [
`CREATE TABLE IF NOT EXISTS cm99_users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'user',
 status TEXT NOT NULL DEFAULT 'active',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_wallets (
 user_id INTEGER PRIMARY KEY,
 points INTEGER NOT NULL DEFAULT 1000,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES cm99_users(id)
)`,
`CREATE TABLE IF NOT EXISTS cm99_sessions (
 token_hash TEXT PRIMARY KEY,
 user_id INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES cm99_users(id)
)`,
`CREATE TABLE IF NOT EXISTS cm99_games (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 category TEXT NOT NULL,
 description TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_scores (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL,
 game_id INTEGER NOT NULL,
 score INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_referrals (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 referrer_id INTEGER NOT NULL,
 referred_id INTEGER NOT NULL UNIQUE,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_announcements (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 title TEXT NOT NULL,
 message TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_settings (
 setting_key TEXT PRIMARY KEY,
 setting_value TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`,
`CREATE TABLE IF NOT EXISTS cm99_admin_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 admin_id INTEGER NOT NULL,
 action TEXT NOT NULL,
 details TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`
];

const seedGames = [
  ["Reaction Rush", "Arcade", "Tap as quickly as you can. Free practice game."],
  ["Number Sprint", "Puzzle", "Solve quick number questions and earn score."],
  ["Memory Match", "Puzzle", "Find matching pairs and train your memory."],
  ["Focus Challenge", "Arcade", "Test your focus with a short free challenge."],
  ["Color Tap", "Casual", "Tap the requested color before time runs out."],
  ["Quick Quiz", "Quiz", "Answer general-knowledge questions for points."]
];

async function init(db) {
  for (const sql of schema) await db.prepare(sql).run();
  const row = await db.prepare("SELECT COUNT(*) AS n FROM cm99_games").first();
  if (!row || row.n === 0) {
    for (const g of seedGames) {
      await db.prepare("INSERT INTO cm99_games (name, category, description) VALUES (?, ?, ?)")
        .bind(...g).run();
    }
  }
}

const enc = new TextEncoder();
function b64(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sha256(value) {
  return b64(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}
async function passwordHash(password, salt) {
  const material = await crypto.subtle.importKey("raw", enc.encode(password + salt), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode(salt), iterations:120000, hash:"SHA-256"}, material, 256);
  return b64(bits);
}
function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
}
function html() {
return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${BRAND}</title><style>
:root{--bg:#090909;--panel:#171717;--gold:#d8ad45;--muted:#aaa;--line:#302817}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#fff;font:15px Arial,sans-serif}
header{position:sticky;top:0;background:#101010;border-bottom:1px solid var(--line);padding:13px 16px;display:flex;align-items:center;justify-content:space-between;z-index:2}
.logo{font-size:22px;font-weight:900;color:var(--gold);letter-spacing:1px}.small{color:var(--muted);font-size:12px}
button{border:0;border-radius:8px;padding:10px 14px;background:var(--gold);color:#111;font-weight:bold;cursor:pointer}
button.secondary{background:#292929;color:#fff;border:1px solid #4b402a}
input{width:100%;padding:12px;border-radius:8px;border:1px solid #51452d;background:#0d0d0d;color:white;margin:6px 0 12px}
main{max-width:1100px;margin:auto;padding:16px}.hero{padding:24px;border:1px solid #59451d;border-radius:14px;background:linear-gradient(120deg,#2a1d08,#121212 65%);margin:12px 0 20px}
.hero h1{color:var(--gold);margin:0 0 8px}.sectionhead{display:flex;align-items:center;justify-content:space-between;margin:22px 0 12px}
.providers,.games{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.tile,.game{background:var(--panel);border:1px solid #302b20;border-radius:12px;padding:14px}
.provider{font-size:18px;color:var(--gold);font-weight:800}.game h3{margin:0 0 6px}.game p{color:var(--muted);font-size:13px;min-height:32px}
.tag{display:inline-block;color:var(--gold);font-size:11px;border:1px solid #57451f;border-radius:20px;padding:4px 8px;margin-bottom:10px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.hidden{display:none!important}.panel{background:var(--panel);padding:16px;border:1px solid #302b20;border-radius:12px;margin:12px 0}
nav{display:flex;gap:8px;overflow:auto;padding:10px 0}.notice{font-size:12px;color:#bbb;line-height:1.5}
#auth{max-width:420px;margin:30px auto}.balance{color:var(--gold);font-weight:bold}
@media(min-width:650px){.providers{grid-template-columns:repeat(4,1fr)}.games{grid-template-columns:repeat(3,1fr)}}
</style></head><body>
<header><div class="logo">CM99 <span style="color:white">GAMING</span></div><div class="row"><span id="userLabel" class="small">Guest</span><button id="authBtn" onclick="showAuth()">Login</button></div></header>
<main>
<section class="hero"><div class="tag">FREE-TO-PLAY</div><h1>Play. Practice. Enjoy.</h1><p class="small">A free gaming lounge with practice points. Points have no cash value and cannot be purchased or withdrawn.</p><div class="row"><span class="balance" id="balance">Guest mode</span><button onclick="showAuth()">Join free</button></div></section>
<div id="auth" class="panel hidden"><h2 id="authTitle">Create account</h2><input id="username" placeholder="Username"><input id="email" type="email" placeholder="Email"><input id="password" type="password" placeholder="Password (8+ characters)"><input id="adminKey" placeholder="Admin setup key (leave blank for normal account)"><div class="row"><button onclick="register()">Create account</button><button class="secondary" onclick="login()">Login instead</button><button class="secondary" onclick="hideAuth()">Close</button></div><p id="authMsg" class="notice"></p></div>
<section><div class="sectionhead"><h2>Game providers</h2><span class="small">Provider directory</span></div><div class="providers" id="providers"></div><p class="notice">Provider names are shown as directory categories only. Third-party games and logos are not included unless their owners authorize integration. Select a free CM99 game below to play.</p></section>
<section><div class="sectionhead"><h2>Popular free games</h2><span class="small">Practice points only</span></div><div class="games" id="games"></div></section>
<section class="panel"><h2>Leaderboard</h2><div id="leaderboard" class="notice">Loading scores…</div></section>
<section class="panel"><h2>Announcements</h2><div id="announcements" class="notice">No announcements yet.</div></section>
<section id="admin" class="panel hidden"><h2>Admin dashboard</h2><p class="notice">Manage users, games and announcements. Admin actions are logged.</p><div id="adminData"></div>
<h3>Add announcement</h3><input id="annTitle" placeholder="Announcement title"><input id="annMessage" placeholder="Announcement message"><button onclick="addAnnouncement()">Publish announcement</button>
<h3>Add free game to catalogue</h3><input id="gameName" placeholder="Game name"><input id="gameCategory" placeholder="Category"><input id="gameDesc" placeholder="Short description"><button onclick="addGame()">Add game</button>
</section>
<section class="panel"><b>Fair-play notice</b><p class="notice">CM99 points are demo game points only. They cannot be bought, transferred, exchanged, or redeemed for money or prizes. No betting or cash-out features are provided.</p></section>
</main>
<script>
let token=localStorage.getItem('cm99_token')||'', me=null, games=[];
const $=id=>document.getElementById(id);
async function api(path,body){let r=await fetch('/api'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});let d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d}
function showAuth(){ $('auth').classList.remove('hidden');$('authMsg').textContent=''; }
function hideAuth(){ $('auth').classList.add('hidden'); }
function showRegister(){ $('authTitle').textContent='Create account';$('adminKey').classList.remove('hidden'); }
async function register(){try{let d=await api('/register',{username:$('username').value,email:$('email').value,password:$('password').value,adminKey:$('adminKey').value});token=d.token;localStorage.setItem('cm99_token',token);hideAuth();await boot()}catch(e){$('authMsg').textContent=e.message}}
async function login(){try{let d=await api('/login',{email:$('email').value,password:$('password').value});token=d.token;localStorage.setItem('cm99_token',token);hideAuth();await boot()}catch(e){$('authMsg').textContent=e.message}}
async function logout(){token='';me=null;localStorage.removeItem('cm99_token');await boot()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function boot(){
 $('providers').innerHTML=['JILI','SPRIBE','PG','JDB'].map(p=>'<div class="tile"><div class="provider">'+p+'</div><div class="small">Provider category</div></div>').join('');
 try{let d=await api('/me');me=d.user;$('userLabel').textContent=me.username;$('balance').textContent=d.points+' practice points';$('authBtn').textContent='Logout';$('authBtn').onclick=logout;if(me.role==='admin'){ $('admin').classList.remove('hidden');loadAdmin();}}catch(e){me=null;$('userLabel').textContent='Guest';$('balance').textContent='Guest mode';$('authBtn').textContent='Login';$('authBtn').onclick=showAuth;$('admin').classList.add('hidden')}
 try{games=(await api('/games')).games}catch(e){games=[]}
 $('games').innerHTML=games.map(g=>'<div class="game"><span class="tag">'+esc(g.category)+'</span><h3>'+esc(g.name)+'</h3><p>'+esc(g.description)+'</p><button onclick="play('+g.id+')">Play free</button></div>').join('');
 try{let l=await api('/leaderboard');$('leaderboard').innerHTML=l.rows.length?l.rows.map((r,i)=>(i+1)+'. '+esc(r.username)+' — '+r.score+' score').join('<br>'):'No scores yet'}catch(e){}
 try{let a=await api('/announcements');$('announcements').innerHTML=a.rows.length?a.rows.map(x=>'<p><b>'+esc(x.title)+'</b><br>'+esc(x.message)+'</p>').join(''):'No announcements yet'}catch(e){}
}
async function play(id){
 if(!me){showAuth();return}
 let g=games.find(x=>x.id===id);if(!g)return;
 let score=0;
 if(g.name==='Number Sprint'){
   for(let i=0;i<3;i++){let a=Math.floor(Math.random()*12)+2,b=Math.floor(Math.random()*12)+2;let answer=prompt('Question '+(i+1)+'/3: '+a+' × '+b+' = ?');if(answer===null)break;if(Number(answer)===a*b)score+=30;}
 } else if(g.name==='Memory Match'){
   let seq=Array.from({length:5},()=>Math.floor(Math.random()*9)+1);alert('Memorize these numbers: '+seq.join(' '));let answer=prompt('Enter the numbers in the same order, separated by spaces');if(answer&&answer.trim()===seq.join(' '))score=100;
 } else if(g.name==='Quick Quiz'){
   const q=[['Which planet is known as the Red Planet?','mars'],['How many sides does a triangle have?','3'],['What is 5 + 7?','12']];for(const item of q){let a=prompt(item[0]);if(a===null)break;if(a.trim().toLowerCase()===item[1])score+=30;}
 } else {
   score=Math.floor(Math.random()*31)+10;
   alert('Practice round completed. Your demo score: '+score);
 }
 try{let d=await api('/score',{gameId:id,score});alert('Practice session saved. Score: '+score+'\\nYour points: '+d.points);await boot()}catch(e){alert(e.message)}
}
async function addAnnouncement(){try{await api('/admin/announcement',{title:$('annTitle').value,message:$('annMessage').value});$('annTitle').value='';$('annMessage').value='';alert('Announcement published');await boot();await loadAdmin()}catch(e){alert(e.message)}}
async function addGame(){try{await api('/admin/game',{name:$('gameName').value,category:$('gameCategory').value,description:$('gameDesc').value});$('gameName').value='';$('gameCategory').value='';$('gameDesc').value='';alert('Game added');await boot();await loadAdmin()}catch(e){alert(e.message)}}
async function loadAdmin(){try{let d=await api('/admin');$('adminData').innerHTML='<p>Registered users: '+d.users+'</p><p>Saved practice scores: '+d.scores+'</p><h3>Users</h3>'+d.userList.map(u=>'<p>'+esc(u.username)+' — '+esc(u.email)+' — '+esc(u.status)+' <button class="secondary" onclick="toggleUser('+u.id+',\''+u.status+'\')">'+(u.status==='active'?'Suspend':'Activate')+'</button></p>').join('')+'<h3>Games</h3>'+d.gameList.map(g=>'<p>'+esc(g.name)+' ('+esc(g.category)+') <button class="secondary" onclick="toggleGame('+g.id+',\''+g.status+'\')">'+(g.status==='active'?'Disable':'Enable')+'</button></p>').join('')}catch(e){$('adminData').textContent=e.message}}
async function toggleUser(id,status){try{await api('/admin/user',{id,status:status==='active'?'suspended':'active'});await loadAdmin()}catch(e){alert(e.message)}}
async function toggleGame(id,status){try{await api('/admin/game/status',{id,status:status==='active'?'disabled':'active'});await boot();await loadAdmin()}catch(e){alert(e.message)}}
boot();
</script></body></html>`;
}

async function getUser(request, db) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  const hash = await sha256(token);
  const row = await db.prepare(`SELECT u.id,u.username,u.email,u.role,u.status,s.expires_at
    FROM cm99_sessions s JOIN cm99_users u ON u.id=s.user_id WHERE s.token_hash=?`).bind(hash).first();
  if (!row || row.expires_at < Date.now() || row.status !== "active") return null;
  return row;
}
async function newSession(db, userId) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await sha256(token);
  await db.prepare("INSERT INTO cm99_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
    .bind(hash,userId,Date.now()+30*24*60*60*1000).run();
  return token;
}
async function handleApi(request, env, url) {
  const db = env.DB;
  const path = url.pathname.replace(/^\/api/, "");
  let body = {};
  if (request.method === "POST") { try { body = await request.json(); } catch { return json({error:"Invalid JSON"},400); } }

  if (path === "/register" && request.method === "POST") {
    const username = String(body.username||"").trim();
    const email = String(body.email||"").trim().toLowerCase();
    const password = String(body.password||"");
    if (username.length < 3 || username.length > 24) return json({error:"Username must be 3–24 characters."},400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:"Enter a valid email."},400);
    if (password.length < 8) return json({error:"Password must be at least 8 characters."},400);
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await passwordHash(password,salt);
    const adminEmail = String(env.ADMIN_EMAIL||"").toLowerCase();
    const wantsAdmin = adminEmail && email === adminEmail && env.ADMIN_BOOTSTRAP_KEY && body.adminKey === env.ADMIN_BOOTSTRAP_KEY;
    try {
      const r = await db.prepare("INSERT INTO cm99_users(username,email,password_hash,role) VALUES(?,?,?,?)")
        .bind(username,email,salt+"$"+hash,wantsAdmin?"admin":"user").run();
      await db.prepare("INSERT INTO cm99_wallets(user_id,points) VALUES(?,1000)").bind(r.meta.last_row_id).run();
      const token = await newSession(db,r.meta.last_row_id);
      return json({token});
    } catch { return json({error:"Username or email already exists."},409); }
  }
  if (path === "/login" && request.method === "POST") {
    const email=String(body.email||"").toLowerCase(), password=String(body.password||"");
    const u=await db.prepare("SELECT id,password_hash,status FROM cm99_users WHERE email=?").bind(email).first();
    if(!u || u.status!=="active") return json({error:"Invalid login."},401);
    const [salt,stored]=u.password_hash.split("$");
    if(await passwordHash(password,salt)!==stored) return json({error:"Invalid login."},401);
    return json({token:await newSession(db,u.id)});
  }
  if (path === "/games" && request.method === "GET") {
    const result=await db.prepare("SELECT id,name,category,description FROM cm99_games WHERE status='active' ORDER BY id").all();
    return json({games:result.results||[]});
  }
  if (path === "/announcements" && request.method === "GET") {
    const result=await db.prepare("SELECT id,title,message,created_at FROM cm99_announcements WHERE active=1 ORDER BY id DESC LIMIT 10").all();
    return json({rows:result.results||[]});
  }
  if (path === "/leaderboard" && request.method === "GET") {
    const result=await db.prepare("SELECT u.username,MAX(s.score) AS score FROM cm99_scores s JOIN cm99_users u ON u.id=s.user_id WHERE u.status='active' GROUP BY u.id ORDER BY score DESC LIMIT 10").all();
    return json({rows:result.results||[]});
  }
  const user=await getUser(request,db);
  if(path==="/me" && request.method==="GET"){
    if(!user)return json({error:"Please log in."},401);
    const w=await db.prepare("SELECT points FROM cm99_wallets WHERE user_id=?").bind(user.id).first();
    return json({user:{id:user.id,username:user.username,email:user.email,role:user.role},points:w?.points||0});
  }
  if(path==="/score" && request.method==="POST"){
    if(!user)return json({error:"Please log in."},401);
    const gameId=Number(body.gameId), score=Math.max(0,Math.min(100000,Number(body.score)||0));
    const g=await db.prepare("SELECT id FROM cm99_games WHERE id=? AND status='active'").bind(gameId).first();
    if(!g)return json({error:"Game not found."},404);
    await db.prepare("INSERT INTO cm99_scores(user_id,game_id,score) VALUES(?,?,?)").bind(user.id,gameId,score).run();
    const w=await db.prepare("SELECT points FROM cm99_wallets WHERE user_id=?").bind(user.id).first();
    return json({points:w?.points||0});
  }
  if(path.startsWith("/admin")){
    if(!user || user.role!=="admin")return json({error:"Admin access required."},403);
    if(path==="/admin" && request.method==="GET"){
      const a=await db.prepare("SELECT COUNT(*) n FROM cm99_users").first();
      const b=await db.prepare("SELECT COUNT(*) n FROM cm99_scores").first();
      const users=await db.prepare("SELECT id,username,email,status FROM cm99_users ORDER BY id DESC LIMIT 100").all();
      const games=await db.prepare("SELECT id,name,category,status FROM cm99_games ORDER BY id DESC").all();
      return json({users:a.n,scores:b.n,userList:users.results||[],gameList:games.results||[]});
    }
    if(path==="/admin/announcement" && request.method==="POST"){
      const title=String(body.title||"").trim(), message=String(body.message||"").trim();
      if(!title || !message)return json({error:"Title and message are required."},400);
      await db.prepare("INSERT INTO cm99_announcements(title,message) VALUES(?,?)").bind(title.slice(0,100),message.slice(0,1000)).run();
      await db.prepare("INSERT INTO cm99_admin_logs(admin_id,action,details) VALUES(?,?,?)").bind(user.id,"announcement",title).run();
      return json({ok:true});
    }
    if(path==="/admin/game" && request.method==="POST"){
      const name=String(body.name||"").trim(), category=String(body.category||"").trim(), description=String(body.description||"").trim();
      if(!name || !category || !description)return json({error:"All game fields are required."},400);
      await db.prepare("INSERT INTO cm99_games(name,category,description) VALUES(?,?,?)").bind(name.slice(0,80),category.slice(0,40),description.slice(0,240)).run();
      await db.prepare("INSERT INTO cm99_admin_logs(admin_id,action,details) VALUES(?,?,?)").bind(user.id,"game_added",name).run();
      return json({ok:true});
    }
    if(path==="/admin/game/status" && request.method==="POST"){
      await db.prepare("UPDATE cm99_games SET status=? WHERE id=?").bind(body.status==="active"?"active":"disabled",Number(body.id)).run();
      await db.prepare("INSERT INTO cm99_admin_logs(admin_id,action,details) VALUES(?,?,?)").bind(user.id,"game_status",String(body.id)).run();
      return json({ok:true});
    }
    if(path==="/admin/user" && request.method==="POST"){
      const id=Number(body.id); if(id===user.id)return json({error:"You cannot suspend your own account."},400);
      await db.prepare("UPDATE cm99_users SET status=? WHERE id=?").bind(body.status==="active"?"active":"suspended",id).run();
      await db.prepare("INSERT INTO cm99_admin_logs(admin_id,action,details) VALUES(?,?,?)").bind(user.id,"user_status",String(id)).run();
      return json({ok:true});
    }
  }
  return json({error:"Not found."},404);
}

export default {
  async fetch(request, env) {
    try {
      if (!env.DB) return new Response("D1 binding DB is missing.",{status:500});
      await init(env.DB);
      const url=new URL(request.url);
      if(url.pathname.startsWith("/api/")) return await handleApi(request,env,url);
      if(url.pathname==="/health") return json({ok:true,app:BRAND});
      return new Response(html(),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
    } catch (e) {
      return new Response("CM99 error: "+(e?.message||"Unknown error"),{status:500});
    }
  }
};