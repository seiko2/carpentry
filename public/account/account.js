const statusLine=document.querySelector('#status'), options=document.querySelector('#options'), logout=document.querySelector('#logout');
async function refresh(){
  const response=await fetch('/api/customer/session',{cache:'no-store'});
  if(!response.ok)throw Error();
  const {user,enabled}=await response.json();
  options.hidden=Boolean(user);logout.hidden=!user;
  for(const link of options.querySelectorAll('[data-provider]')){
    const id=link.dataset.provider;
    if(enabled.includes(id))link.href='/api/customer/start?provider='+id;
    else{link.setAttribute('aria-disabled','true');link.append(' · Setup pending');}
  }
  const issue=new URLSearchParams(location.search).get('status');
  statusLine.textContent=user?'Signed in as '+user.label:issue==='retry'?'Sign-in was interrupted. Choose a method to try again.':issue==='unavailable'?'That provider is awaiting setup.':'Choose how to sign in to the workshop.';
}
logout.onclick=async()=>{try{const r=await fetch('/api/customer/logout',{method:'POST'});if(!r.ok)throw Error();location.replace('/account/');}catch{statusLine.textContent='Could not sign out. Please try again.';}};
refresh().catch(()=>statusLine.textContent='Could not load sign-in options. Please refresh the page.');
