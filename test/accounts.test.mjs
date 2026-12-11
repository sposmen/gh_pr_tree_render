import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Sails from 'sails';
import security from '../lib/accounts.js';
import initializeSqlite from '../lib/initialize-sqlite.js';

test('token encryption binds ciphertext to account and rejects tampering',()=>{
  const key=randomBytes(32), a=security.seal(key,'alice','token');
  assert.notDeepEqual(a,security.seal(key,'bob','token'));
  assert.equal(security.open(key,'alice',a),'token');
  assert.throws(()=>security.open(key,'bob',a)); a[28]^=1;
  assert.throws(()=>security.open(key,'alice',a));
});

test('registration, sessions, config and cached PRs are account scoped',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pr-auth-')); const app=new Sails.Sails();
  process.env.APP_KEY_FILE=join(dir,'master');
  await new Promise((ok,fail)=>app.lift({port:'0',environment:'test',log:{level:'error'}, hooks:{grunt:false,sockets:false},models:{migrate:'safe'},datastores:{default:{adapter:'sails-sqlite',url:join(dir,'temp.sqlite')}}},err=>err?fail(err):ok()));
  t.after(async()=>{await new Promise(ok=>app.lower(ok));rmSync(dir,{recursive:true,force:true});});
  const base=`http://127.0.0.1:${app.hooks.http.server.address().port}/api/v1/`;
  const call=(path,cookie='',body,csrf=true)=>fetch(base+path,{method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json',...(csrf?{'X-App-Request':'1'}:{})},body:body&&JSON.stringify(body)});
  assert.equal((await call('config')).status,401);
  const password='three words for testing';
  async function register(login){const invite=randomBytes(24).toString('hex'); process.env.APP_INVITE_HASH=security.digest(invite);
    const data={login,name:'Tester',password,invite,accepted:'1'};
    assert.equal((await call('register','',{...data,accepted:false})).status,400);
    assert.equal((await call('register','',{...data,password:'short'})).status,400);
    const r=await call('register','',data);assert.equal(r.status,204);
    assert.match(r.headers.get('set-cookie'),/HttpOnly/i); assert.match(r.headers.get('set-cookie'),/SameSite=Strict/i);
    assert.equal((await call('register','',{...data,login:'unused'})).status,409);
    return r.headers.get('set-cookie').split(';')[0];}
  const database=app.getDatastore().manager;
  database.prepare('INSERT INTO config(name,value) VALUES (?,?)').run('github_token','legacy-only');
  database.prepare('INSERT INTO repo(owner,repo,nodes) VALUES (?,?,?)').run('shared','repo','{}');
  initializeSqlite(database);
  const a=await register('alice'), b=await register('bob');
  assert.equal(security.credentials('alice'),null);
  assert.equal(await app.models.repo.count({}),0);
  assert.equal(database.prepare('SELECT count(*) AS n FROM config').get().n,0);
  assert.notDeepEqual(security.account('alice').verifier,security.account('bob').verifier);
  assert.equal((await call('config',a,{token:'fake-token'},false)).status,403);
  assert.equal((await call('config',a,{token:'fake-token'})).status,204);
  assert.deepEqual(await (await call('config',a)).json(),{configured:true});
  assert.deepEqual(await (await call('config',b)).json(),{configured:false});
  const namespace=security.account('alice').namespace;
  const cachedPR={title:'private',headRefName:'feature/login',author:{login:'other'},assignees:{nodes:[{login:'github-alice'}]}};
  const viewer={login:'github-alice'};
  await app.models.repo.create({owner:namespace,repo:JSON.stringify(['org','repo']),nodes:{viewer,repository:{pullRequests:{nodes:[cachedPR]}}}});
  const originalFetch=globalThis.fetch;
  const requests=[];
  const treeQueries=[];
  const githubPR={...cachedPR,reviewRequests:{nodes:[{requestedReviewer:{login:'github-alice'}}]}};
  globalThis.fetch=(url,init)=>{
    if (String(url).startsWith('https://api.github.com/')) {
      const auth=new Headers(init.headers).get('authorization');
      if (auth?.endsWith('fake-token') && String(url)==='https://api.github.com/graphql') {
        treeQueries.push(JSON.parse(init.body).query);
        return Promise.resolve(Response.json({data:{viewer,repository:{pullRequests:{nodes:[githubPR]}}}}));
      }
      requests.push(auth);
      return Promise.resolve(Response.json({message:'Forbidden'},{status:403}));
    }
    return originalFetch(url,init);
  };
  t.after(()=>{globalThis.fetch=originalFetch;});
  const expectedTree={nodes:[githubPR],viewerLogin:'github-alice',error:null};
  assert.deepEqual(await (await call('tree/org/repo',a)).json(),expectedTree);
  assert.equal(treeQueries.length,1); // Replace the legacy cache entry.
  assert.match(treeQueries[0],/viewer\s*\{\s*login/);
  assert.match(treeQueries[0],/assignees\([^)]*\)\s*\{\s*nodes\s*\{\s*login/);
  assert.match(treeQueries[0],/reviewRequests\([^)]*\)\s*\{\s*nodes\s*\{\s*requestedReviewer\s*\{\s*\.\.\. on User\s*\{\s*login/);
  assert.equal((await call('config',b,{token:'fake-denied'})).status,204);
  assert.equal((await (await call('tree/org/repo',b)).json()).nodes,null);
  assert.equal((await (await call('tree/org/repo/refresh',b,{})).json()).nodes,null);
  const updatePath='tree/org/repo/direct-updates';
  const update={base:'main',head:'child',number:2,headSha:'a'.repeat(40),baseSha:'b'.repeat(40)};
  assert.equal((await call(updatePath,'',update)).status,401);
  assert.equal((await call(updatePath,b,update,false)).status,403);
  assert.deepEqual(await (await call(`${updatePath}?base=main`,b)).json(),{error:'Access unavailable or limited'});
  assert.deepEqual(await (await call(updatePath,b,update)).json(),{status:'Access unavailable or limited'});
  assert.equal(requests.length,4);assert.ok(requests.every(auth=>auth.endsWith('fake-denied')));
  assert.equal((await call('repo',b)).status,404);
  assert.deepEqual(await (await call('tree/org/repo',a)).json(),expectedTree);
  assert.equal(treeQueries.length,1); // Reuse the updated cache.
  assert.deepEqual(await (await call('tree/org/repo/refresh',a,{})).json(),expectedTree);
  assert.equal(treeQueries.length,2);

  const sliding = await call('login','',{login:'alice',password,autoRenew:true});
  assert.equal(sliding.status,204);
  const slidingCookie = sliding.headers.get('set-cookie').split(';')[0];
  const slidingSession = database.prepare("SELECT id, expires FROM app_sessions WHERE json_extract(payload, '$.autoRenew') = 1");
  const {id} = slidingSession.get();
  const deadline = Date.now() + 3600_000;
  database.prepare("UPDATE app_sessions SET expires = ?, payload = json_set(payload, '$.until', ?) WHERE id = ?").run(deadline,deadline,id);
  const poll = cookie => fetch(base+'tree/org/repo',{headers:{cookie,'X-Tree-Poll':'1'}});
  assert.equal((await poll('')).status,401);
  assert.deepEqual(await (await poll(slidingCookie)).json(),expectedTree);
  assert.equal(treeQueries.length,2); // The poll honors the cache TTL.
  database.prepare('UPDATE repo SET updatedAt = ? WHERE owner = ?').run(Date.now() - 31*60_000, namespace);
  assert.deepEqual(await (await poll(slidingCookie)).json(),expectedTree);
  assert.equal(treeQueries.length,3);
  assert.equal(slidingSession.get().expires,deadline); // Polling is not user activity.
  assert.equal((await call('session',slidingCookie)).status,200);
  assert.ok(slidingSession.get().expires > deadline);
  assert.equal((await call('logout',slidingCookie,{})).status,204);

  assert.equal((await call('config',a,{token:''})).status,204);
  assert.equal(await app.models.repo.count({owner:namespace}),0);
  assert.equal((await call('logout',a,{})).status,204);
  assert.equal((await call('session',a)).status,401);
  assert.equal((await call('login','',{login:'alice',password:'incorrect'})).status,401);
  const logged=await call('login','',{login:'alice',password}); assert.equal(logged.status,204);
  const cookie=logged.headers.get('set-cookie').split(';')[0];
  await call('config',cookie,{token:'replacement'});
  assert.equal((await call('password',cookie,{current:password,password:'changed long password phrase'})).status,204);
  assert.equal((await call('session',cookie)).status,401);
  assert.equal(security.credentials('alice').value,'replacement');
  for(let i=0;i<16;i++){await call('login','',{login:'!!!'});}
  assert.equal((await call('login','',{login:'alice',password})).status,429);
});
