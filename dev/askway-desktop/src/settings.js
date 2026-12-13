'use strict';
const address = document.getElementById('address');
const result = document.getElementById('result');
const check = document.getElementById('check');
const connect = document.getElementById('connect');
let busy = false;
window.askwayDesktop.info().then(info => { address.value = info.serviceUrl || ''; document.getElementById('current').textContent = info.serviceUrl || '尚未设置'; document.getElementById('version').textContent = '问途桌面客户端 ' + info.version; }).catch(() => report({ok:false,message:'连接配置读取失败，请重新启动问途。'}));
function report(value) { result.textContent = value.message; result.className = value.ok ? 'success' : 'error'; }
async function run(action) { if(busy)return; busy=true;check.disabled=true;connect.disabled=true;result.className='';result.textContent='正在检查服务连接…';try{report(await action(address.value));}catch{report({ok:false,message:'操作未完成，请检查地址后重试。'});}finally{busy=false;check.disabled=false;connect.disabled=false;} }
check.addEventListener('click',()=>run(window.askwayDesktop.checkService));
document.getElementById('connection').addEventListener('submit',event=>{event.preventDefault();run(window.askwayConnection.connect);});
