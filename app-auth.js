(() => {
'use strict';
const el=id=>document.getElementById(id);
let activeUser=null, generation=0;
function lock(message){
 generation++;activeUser=null;clearSearchCaches();clearPackReceipt();
 if(window.CarManagerHistory)window.CarManagerHistory.reset();
 el('app-shell').classList.add('hidden');el('app-shell').inert=true;
 el('auth-modal').classList.remove('hidden');el('auth-status').textContent=message;
 el('auth-submit').disabled=false;
}
async function unlock(session){
 if(!session?.user){lock('Sign in to continue.');return;}
 if(activeUser===session.user.id)return;
 const token=++generation;
 activeUser=session.user.id;
 el('auth-submit').disabled=true;
 el('auth-status').textContent='Loading app…';
 try{
 await initAuthenticatedApp();
 if(window.CarManagerHistory)await window.CarManagerHistory.refresh();
 if(token!==generation)return;
 el('auth-modal').classList.add('hidden');
 el('app-shell').classList.remove('hidden');el('app-shell').inert=false;
 }catch(e){if(token===generation)lock('Unable to load app: '+e.message);}
}
el('auth-form').addEventListener('submit',async e=>{
 e.preventDefault();el('auth-submit').disabled=true;el('auth-status').textContent='Signing in…';
 try{
 const {data,error}=await db.auth.signInWithPassword({email:el('auth-email').value.trim(),password:el('auth-password').value});
 el('auth-password').value='';
 if(error)throw error;
 await unlock(data.session);
 }catch(e){lock(e.message||'Sign-in failed.');}
});
el('auth-logout').addEventListener('click',async()=>{
 const {error}=await db.auth.signOut();
 if(error){alert('Sign out failed: '+error.message);return;}
 lock('Signed out.');location.reload();
});
db.auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'){lock('Signed out.');return;}
 if(event==='SIGNED_IN'||event==='INITIAL_SESSION')setTimeout(()=>unlock(session),0);
});
db.auth.getSession().then(({data,error})=>{
 if(error)lock(error.message);else if(data.session)unlock(data.session);else if(!activeUser)lock('Sign in to continue.');
}).catch(e=>lock(e.message));
})();