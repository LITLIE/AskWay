import type { AlongRouteRefreshIntent, TripDetail } from '../../api/types';
export interface VersionRouteRefreshState {phase:'IDLE'|'PREPARING'|'LOADING'|'READY'|'ERROR';notice:string|null;canRetry:boolean}
export interface VersionRouteRefreshOutcome {detail:TripDetail;notice:string|null}
type Current = ()=>boolean;
type Dependencies = {prepare:(versionId:string,current:Current)=>Promise<AlongRouteRefreshIntent>;load:(versionId:string,intentToken:string|undefined,current:Current)=>Promise<TripDetail>};
const authError=(error:unknown)=>[1002,1003].includes((error as {code?:number}|null)?.code??0);
const cancelled=(error:unknown)=>(error as {name?:string}|null)?.name==='AbortError';
/** One explicit click event and its retries. The opaque authorization never enters a trip DTO. */
export class VersionRouteRefreshOperation {
  state:VersionRouteRefreshState={phase:'IDLE',notice:null,canRetry:false};
  #deps:Dependencies;#scope='';#version='';#epoch=0;#begun=false;#prepared=false;
  #intent:AlongRouteRefreshIntent|null=null;#prepareNotice:string|null=null;
  #flight:Promise<VersionRouteRefreshOutcome|null>|null=null;
  constructor(deps:Dependencies){this.#deps=deps;}
  bind(scope:string,versionId:string|undefined){const version=versionId??'';if(scope!==this.#scope||version!==this.#version){this.cancel();this.#scope=scope;this.#version=version;}}
  cancel(){this.#epoch++;this.#begun=false;this.#prepared=false;this.#intent=null;this.#prepareNotice=null;this.#flight=null;this.state={phase:'IDLE',notice:null,canRetry:false};}
  begin(){if(this.#flight)return this.#flight;if(!this.#scope||!this.#version)return Promise.resolve(null);this.cancel();this.#begun=true;return this.#run();}
  retry(){return this.#begun?this.#run():Promise.resolve(null);}
  #run(){if(this.#flight)return this.#flight;const epoch=this.#epoch,version=this.#version,current=()=>epoch===this.#epoch&&version===this.#version;const promise=this.#execute(version,current);this.#flight=promise;void promise.finally(()=>{if(this.#flight===promise)this.#flight=null;}).catch(()=>{});return promise;}
  async #execute(version:string,current:Current):Promise<VersionRouteRefreshOutcome|null>{
    try{
      if(!this.#prepared){
        this.#prepared=true;this.state={phase:'PREPARING',notice:null,canRetry:false};
        try{
          const intent=await this.#deps.prepare(version,current);if(!current())return null;
          if(intent&&typeof intent.intentToken==='string'&&intent.intentToken.length>0&&intent.intentToken.length<=128&&typeof intent.expiresAt==='string'&&Number.isFinite(Date.parse(intent.expiresAt)))this.#intent={intentToken:intent.intentToken,expiresAt:intent.expiresAt};
          else this.#prepareNotice='沿途刷新授权暂不可用，在线路线参考仍可读取。';
        }catch(error){if(!current())return null;if(authError(error)||cancelled(error))throw error;this.#prepareNotice='沿途刷新授权未取得，在线路线参考仍可读取。';}
      }
      if(!current())return null;
      this.state={phase:'LOADING',notice:this.#prepareNotice,canRetry:false};
      const received=await this.#deps.load(version,this.#intent?.intentToken,current);if(!current())return null;
      if(received?.version?.versionId!==version)throw Error('Version response does not match the selected reference');
      const usableIntent=!!this.#intent&&Date.parse(this.#intent.expiresAt)>Date.now();
      const detail=usableIntent?received:{...received,alongRouteContext:undefined};
      const notice=this.#prepareNotice??(!usableIntent?'本次沿途刷新授权已失效，在线路线参考仍可查看。':!detail.alongRouteContext?'沿途信息暂不可用，已保存安排与在线路线参考仍可查看。':null);
      this.state={phase:'READY',notice,canRetry:!!notice};return {detail,notice};
    }catch(error){if(!current())return null;if(cancelled(error)){this.cancel();return null;}this.state={phase:'ERROR',notice:authError(error)?'请重新登录后读取在线路线参考。':'在线路线参考读取失败，当前显示的版本已保留，可重试同一次刷新。',canRetry:!authError(error)};return null;}
  }
}
