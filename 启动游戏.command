#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  print '本地游玩需要 Node.js 22.12 或更新版本。也可以直接使用 README 中的公网游戏链接。'
  read -k 1 '?按任意键关闭。'
  exit 1
fi
export PORT=0
node --input-type=module <<'JS'
import {spawn} from 'node:child_process';
import {networkInterfaces} from 'node:os';

const server=spawn(process.execPath,['server.mjs'],{stdio:['inherit','pipe','inherit']});
server.stdout.on('data',chunk=>{
  process.stdout.write(chunk);
  const port=String(chunk).match(/listening on port (\d+)/)?.[1];
  if(!port)return;
  const local='http://localhost:'+port+'/';
  console.log('电脑游玩  '+local);
  for(const network of Object.values(networkInterfaces())){
    for(const ip of network||[]){
      if(ip.family==='IPv4'&&!ip.internal)console.log('同一 Wi-Fi 加入  http://'+ip.address+':'+port+'/');
    }
  }
  console.log('关闭本窗口或按 Ctrl+C 可停止游戏服务。');
  spawn('open',[local],{stdio:'ignore'}).unref();
});
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>server.kill());
server.on('exit',code=>{process.exitCode=code||0});
JS
