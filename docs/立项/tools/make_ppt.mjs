import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const SCRIPT_DIR=path.dirname(fileURLToPath(import.meta.url));
const BASE=path.resolve(SCRIPT_DIR,'..'); // docs/立项：01–04、资料依据
const WORKSPACE=path.resolve(BASE,'../../..'); // 与原脚本相对仓库根上两级一致
const BUILD=path.join(WORKSPACE,'.agent_tmp','askway_revision','ppt_build');
await fs.mkdir(path.join(BUILD,'temp'),{recursive:true});
process.env.TEMP=path.join(BUILD,'temp');
process.env.TMP=path.join(BUILD,'temp');
process.env.PYTHONDONTWRITEBYTECODE='1';
process.env.PYTHONIOENCODING='utf-8';
const RUNTIME='C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies';
process.env.RUNTIME_NODE_MODULES=path.join(RUNTIME,'node/node_modules');
const SKILL='C:/Users/wzc/.codex/plugins/cache/openai-primary-runtime/presentations/26.1005.12141/skills/presentations';
const {FileBlob,PresentationFile}=await import(pathToFileURL(path.join(RUNTIME,'node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs')).href);
const source=path.join(BASE,'04_问途立项报告.pptx');
const p=await PresentationFile.importPptx(await FileBlob.load(source));
const sourceBytes=await fs.readFile(source);
const sourceHash=createHash('sha256').update(sourceBytes).digest('hex');
const old=await p.inspect({kind:'shape,textbox,table,image,chart',maxChars:0});
const ids=[...new Set(old.ndjson.split('\n').filter(Boolean).map(x=>JSON.parse(x)).filter(x=>x.editable!==false&&/^(sh|tb|im|ch)\//.test(x.id??'')).map(x=>x.id))];
p.delete(ids);
if(p.slides.items.length!==18)throw new Error('Expected the 18-slide source deck');
const FONT='微软雅黑';
const BLUE='#185FA5',GREEN='#0F6E56',DARK='#252D36',GRAY='#56626E',LIGHT='#F1F5F8';
const slides=p.slides.items;
const W=1279.968, H=720;
const charter=await fs.readFile(path.join(BASE,'01_团队章程.md'),'utf8');
const roster=charter.split('\n').filter(x=>x.startsWith('|')&&/项目经理|技术经理|前端开发|后端开发|测试与文档/.test(x)).map(x=>x.split('|').slice(1,-1).map(s=>s.trim()));
const names=roster.map(x=>x[0]);
while(names.length<5)names.push('[姓名待填]');
const sources={
 R1:['高德开放平台','搜索 POI','https://lbs.amap.com/api/webservice/guide/api-advanced/search'],
 R2:['高德开放平台','路径规划','https://lbs.amap.com/api/webservice/guide/api/direction'],
 R3:['高德开放平台','Android 导航 SDK 概述','https://lbs.amap.com/api/android-navi-sdk/summary'],
 R4:['Trip.com','TripGenie / Trip.Planner 产品公开资料','https://www.trip.com/newsroom/'],
 R5:['三毛游','官方产品介绍','https://www.sanmaoyou.com/'],
 P1:['高德开放平台','服务协议','https://lbs.amap.com/pages/terms/'],
};
try{Object.assign(sources,JSON.parse(await fs.readFile(path.join(BASE,'资料依据','ppt_sources.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
function text(slide,name,value,x,y,w,h,size=25,bold=false,color=DARK){
 const o=slide.shapes.add({geometry:'textbox',name,position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});
 o.text=value;
 o.text.style={fontSize:size,typeface:FONT,bold,color,insets:0,wrap:'square',autoFit:'none',verticalAlignment:'top'};
 return o;
}
function line(slide,name,x,y,w,color=GREEN,height=4){
 return slide.shapes.add({geometry:'rect',name,position:{left:x,top:y,width:w,height},fill:color,line:{fill:'none',width:0}});
}
function page(n,title,foot=''){
 const s=slides[n-1];s.background.fill='#FFFFFF';
 text(s,`title-${n}`,title,72,46,1140,66,40,true,BLUE);
 line(s,`rule-${n}`,72,127,144);
 if(foot)text(s,`foot-${n}`,foot,72,657,1060,36,16,false,GRAY);
 text(s,`number-${n}`,`${n} / 18`,1150,667,60,24,15,false,GRAY);
 return s;
}
function notes(slide,body,keys=[]){
 const refs=keys.map(k=>sources[k]).filter(Boolean).map((r,i)=>`[${keys[i]}] ${r[0]}：《${r[1]}》。${r[2]}。访问日期：2026-10-07。`).join('\n');
 slide.speakerNotes.text=body+(refs?'\n\n资料来源：\n'+refs:'');
}
function table(s,name,headers,rows,widths,{top=180,height=410,size=23}={}){
 const values=[headers,...rows];
 const t=s.tables.add({rows:values.length,columns:headers.length,left:72,top,width:1136,height,columnWidths:widths,values});
 t.styleOptions={headerRow:true,bandedRows:false};
 t.borders.assign({fill:'#D5DEE6',width:1,style:'solid'});
 for(let r=0;r<values.length;r++)for(let c=0;c<headers.length;c++){
  const cell=t.getCell(r,c);cell.fill=r===0?BLUE:(r%2? '#FFFFFF':LIGHT);
  cell.text.style={fontSize:r===0?size:size,typeface:FONT,color:r===0?'#FFFFFF':DARK,bold:r===0,verticalAlignment:'middle',wrap:'square',autoFit:'none'};
 }
 t.cells.block({row:0,column:0,rowCount:values.length,columnCount:headers.length}).assign({margins:{left:12,right:12,top:9,bottom:9}});
 t.rows[0].height=48;
 for(let i=1;i<values.length;i++)t.rows[i].height=(height-48)/rows.length;
 return t;
}
function rows(s,items,{top=182,gap=100,labelWidth=230,size=27}={}){
 items.forEach(([label,body],i)=>{
  text(s,`label-${i}`,label,72,top+i*gap,labelWidth,68,size,true,BLUE);
  text(s,`body-${i}`,body,92+labelWidth,top+i*gap,1116-labelWidth,82,size,false,DARK);
 });
}
// 1. Keep the original restrained blue cover.
{
 const s=slides[0];s.background.fill='#FFFFFF';line(s,'cover-line',0,0,W,BLUE,11.52);
 text(s,'cover-title','问途 AskWay',86,195,1110,95,64,true,BLUE);
 text(s,'cover-subtitle','商讨式 AI 导游 Agent',86,316,1110,56,34);
 text(s,'cover-type','课程项目立项报告',86,390,1110,48,28,false,GRAY);
 text(s,'cover-meta','问途开发小组\n安卓应用与电脑 Web\n2026 年 10 月 7 日    v1.2',86,488,1110,138,23,false,GRAY);
 notes(s,'项目参照课程《CMMI3级软件过程改进方法与规范》第03章立项管理。当前提交阶段为立项建议。团队成员个人信息由团队补充。');
}
{
 const s=page(2,'团队成员与角色分工','成员共同承担实现与验证，技术经理直接参与关键模块开发');
 table(s,'team',['姓名','角色','主要职责'],[
  [names[0],'项目经理 PM','协调分工和进度，对接交付，组织需求与实地核验'],
  [names[1],'技术经理','技术选型、架构及质量，负责约束规划，支援安卓集成'],
  [names[2],'前端开发','安卓与电脑 Web 交互，地图、行程及播放界面'],
  [names[3],'后端开发','模型与高德接口、账号、行程版本及访问权限'],
  [names[4],'测试与文档','真机与现场检查，讲解复核，过程记录与材料汇总'],
 ],[175,220,741],{height:430,size:22});
 notes(s,'五人编制。个人信息留待团队自行补充。岗位职责、产生方式及协作机制以《团队章程》v1.2为准。');
}
{
 const s=page(3,'角色产生与协作机制');
 rows(s,[
  ['负责人产生','PM 由全组投票产生。技术经理自荐后投票确认。'],
  ['沟通与进度','微信群日常同步，每周例会。任务明确负责人，周五更新进展与风险。'],
  ['评审与分歧','交叉评审代码，技术经理把关关键改动。重大范围及里程碑变更全组投票。'],
  ['共同约定','预计延期提前告知，不隐瞒已知缺陷。重要决定留痕，困难任务共同支援。'],
 ],{gap:112,labelWidth:220,size:26});
 notes(s,'技术问题由技术经理裁决，进度问题由PM裁决。连续两次里程碑履职不力，可按章程启动改选。章程是协作规则的正式载体。');
}
{
 const s=page(4,'选题与使用场景','产品范围：一个城市的重点片区，单日行程，约 20 个候选景点');
 rows(s,[
  ['出游前','用户在电脑上商讨时间、预算和必去景点，查看可执行行程。'],
  ['调整时','删换景点或改变条件后，系统说明变化并重新检查约束。'],
  ['出游中','安卓读取已保存版本，显示步骤与导航指引，前台触发对应讲解。'],
  ['价值假设','减少遗漏条件和反复整理的负担，实际效果通过后续任务观察验证。'],
 ],{gap:108,size:27});
 notes(s,'这页描述待验证的设计场景，用户反馈按后续访谈记录。目标城市、片区及景点名单在M1依据团队可达性确定。约20个景点是初步工作量计划，量化验收指标后定。');
}
{
 const s=page(5,'同类产品的公开能力','资料来自官方公开说明，尚未进行同任务体验对照。来源 [R1–R5]');
 table(s,'products',['对象','公开提供的能力','对问途的启示'],[
  ['高德开放平台','景点检索、路线计算与导航','复用基础能力，核验入口和现场条件'],
  ['Trip.com AI 旅行助手','对话式旅游辅助与行程规划，持续整合旅行服务','商讨规划已有同类方向，应验证具体任务价值'],
  ['三毛游','景点文化内容与实时定位导览','比较讲解质量、触发与播放体验'],
 ],[270,435,431],{height:360,size:25});
 text(s,'product-limitation','官方说明可以证明公开宣称的能力，不能直接证明实际效果或未公开的技术实现。',72,568,1136,66,23,false,GRAY);
 notes(s,'比较依据为本次公开资料核查。定位、深度讲解和多轮商讨按各产品公开能力分别记录，差异待同任务体验。具体产品版本、费用和体验效果需后续同任务测试。',['R1','R2','R3','R4','R5']);
}
{
 const s=page(6,'技术现状与可复用能力','未公开的模型、算法及内部架构均记为未知。来源 [R1–R5]');
 table(s,'technology',['方向','公开可确认的技术或接口','项目采用方式'],[
  ['地图与导航','高德 Web 服务 API\nAndroid 导航 SDK','按端接入，先验证授权及接口'],
  ['旅行对话与规划','Trip.com 公开 AI 旅行辅助与规划能力','自建状态与独立校验\n评估外部模型服务'],
  ['语音与内容','已有语音导览产品\n内部实现未完全公开','人工复核讲解内容，使用 TTS 或预制音频'],
 ],[225,470,441],{height:374,size:24});
 text(s,'tech-boundary','路线预计耗时、景点信息和现场可达性需要分别核对，不能仅凭接口可用判定全程可行。',72,578,1136,62,23,false,GRAY);
 notes(s,'高德POI查询按接口支持的范围返回信息，字段可能为空，路线耗时为估计值。本项目不自建道路导航引擎，不猜测第三方内部模型与算法。',['R1','R2','R3','R4','R5']);
}
{
 const s=page(7,'发展趋势与团队机会','趋势分析依据公开产品演进，市场份额与需求规模待专项调查');
 rows(s,[
  ['产品演进','旅行服务正结合自然语言交互、规划与移动场景，已有产品持续扩展功能。'],
  ['团队切入点','在可反复到访的片区，检查入口、步行情况和讲解位置。'],
  ['重点验证','修改后保留已确认条件，解释取舍，识别无法同时满足的要求。'],
  ['竞争边界','以片区任务检验价值，暂不投入全国覆盖、交易与大规模内容建设。'],
 ],{gap:108,size:26});
 notes(s,'发展趋势依据高德接口能力、Trip.com公开产品说明和三毛游产品形态归纳；团队机会属于待验证定位，不能写成已建立竞争优势。',['R1','R3','R4','R5']);
}
{
 const s=page(8,'用户任务与验证安排','当前采用场景分析，未将访谈计划写成已获得的用户结论');
 table(s,'user-tasks',['任务','需要观察的问题','后续记录'],[
  ['首次规划','用户能否表达并确认时间、预算和必去点','匿名任务记录、遗漏条件与反馈'],
  ['临时调整','删换后是否保留约束，用户是否理解代价','调整前后结果与人工核对'],
  ['手机执行','版本是否一致，定位被拒时能否继续使用','安卓真机记录和异常处理'],
  ['景点讲解','触发位置是否合适，讲解是否清楚可信','现场记录与事实来源'],
 ],[210,490,436],{height:410,size:24});
 notes(s,'M1开展探索性访谈与任务观察，计划招募8–12位体验者，实际完成数另行登记。已有资料由团队补入，未发生的调查不得追填为事实。量化验收阈值另行确定。');
}
{
 const s=page(9,'第一版的五项核心功能','行李清单、自动改道、复杂拖拽、自定义模型、图文分享和实时语音打断后移');
 table(s,'mvp',['模块','第一版做到的程度'],[
  ['商讨偏好','收集并保存已确认条件，支持追问、修正和冲突协商'],
  ['可行行程','生成顺序与时间安排，独立检查硬约束，说明未知项和无解'],
  ['地图与调整','高德地图展示，在候选范围内删换景点并重新计算'],
  ['保存与手机读取','保存业务行程版本，安卓主动读取，执行进度先存本地'],
  ['到点讲解','安卓前台定位触发，支持播放、暂停、手动选择和失败兜底'],
 ],[285,851],{height:430,size:24});
 notes(s,'五项均为P0。iOS、微信小程序、电脑原生程序、交易、公开社区、后台常驻定位、全国多日复杂行程和应用商店上架不纳入首版。安卓仍须构建、签名和安装。');
}
{
 const s=page(10,'商讨与约束检查','交互示例，实际规划结果按运行记录核对');
 text(s,'example','“少走一些，但保留博物馆，预算不能增加。”',72,170,1136,72,32,true,BLUE);
 rows(s,[
  ['保存条件','保留必去点与预算上限，将减少步行作为新的调整要求。'],
  ['规划与检查','查询允许使用的路线输入，检查交通、游览时间及开放信息。'],
  ['解释与确认','说明删换内容和代价。无解时请用户选择调整，确认后生成新版本。'],
 ],{top:285,gap:110,labelWidth:220,size:27});
 notes(s,'大模型负责理解和解释，程序保存状态、规划并独立检查。无解时不静默放弃硬约束；求解超时但已有通过校验的可行候选时才可返回候选。');
}
{
 const s=page(11,'系统架构与数据边界','一个模块化后端服务，控制部署与联调工作量');
 const box=(name,label,x,y,w,h,fill=LIGHT)=>{
  const o=s.shapes.add({geometry:'rect',name,position:{left:x,top:y,width:w,height:h},fill,line:{fill:'#B8C9D8',width:1.3}});
  o.text=label;o.text.style={fontSize:24,typeface:FONT,color:DARK,insets:16,verticalAlignment:'middle',alignment:'center',wrap:'square',autoFit:'none'};return o;
 };
 const web=box('web','电脑 Web\n商讨与地图规划',72,180,330,92);
 const android=box('android','安卓应用\n行程执行与前台讲解',474,180,330,92);
 const backend=box('backend','模块化单后端\n条件状态　规划与校验　账号与版本',72,340,732,110);
 const api=box('external','外部服务\n高德　模型　TTS',887,295,321,130);
 const data=box('owned-data','业务数据与自有内容\n偏好　行程版本　独立核验事实　授权讲解',72,522,732,94);
 for(const [a,b,from,to] of [[web,backend,'bottom','top'],[android,backend,'bottom','top'],[backend,data,'bottom','top'],[backend,api,'right','left']])s.shapes.connect(a,b,{kind:'elbow',fromSide:from,toSide:to,line:{fill:BLUE,width:2},tail:{type:'triangle',width:'sm',length:'sm'}});
 text(s,'api-note','地图 SDK 由客户端接入\n模型与 Web 服务由后端调用\n高德返回数据不默认持久化',862,478,346,123,21,false,GRAY);
 text(s,'call-legend','连线方向：调用或读写',72,632,650,24,16,false,GRAY);
 notes(s,'数据持久化范围受来源及服务条款约束。POI标识、坐标、路线和耗时的留存及派生使用需在M1核实，未获允许不直接写入业务库，不构建高德数据训练集。',['P1']);
}
{
 const s=page(12,'景点信息与服务使用条件','免费范围、产品许可和配额需按实际账号核实。来源 [R1–R3、P1]');
 table(s,'data-policy',['数据／能力','使用安排','不确定性处理'],[
  ['高德地图与路线','按授权查询展示，不默认缓存或落库','先核实数据留存、展示、许可与额度'],
  ['独立实地核验','记录入口、可达性、日期和核验者','观察有时效性，冲突需复核'],
  ['历史文化讲解','使用可靠事实来源，人工改写和复核','复制稿件或图片前确认使用许可'],
  ['定位与账号','前台明确授权，限制访问与留存范围','拒绝定位时提供手动操作'],
 ],[260,440,436],{height:400,size:23});
 notes(s,'高德《服务协议》中的免费使用、缓存存储与AI相关用途条款需要按当前账号和具体产品核实。团队课程部署不自动等于个人免费用途。不得承诺已完成法律审查或获得商业授权。',['R1','R2','R3','P1']);
}
{
 const s=page(13,'自主研发与外部服务决策','第一版采用一套明确的服务组合，暂无外包开发计划');
 table(s,'make-buy',['部件','决策','理由与主要依赖'],[
  ['状态、规划与校验','团队自主实现','形成可解释的业务规则，需处理冲突与未知信息'],
  ['安卓与电脑界面','团队自主实现','围绕五个模块控制范围，早期验证设备集成'],
  ['地图与导航','使用高德服务','复用基础能力，许可、配额与留存规则先核实'],
  ['大模型与语音','评估外部服务','不训练基础模型，控制调用量和不可用时的处理'],
  ['核验事实与讲解','团队整理与复核','保留自采依据及可用来源，承担内容质量责任'],
 ],[280,260,596],{height:430,size:23});
 notes(s,'Make-or-Buy依据建议书第6章。外部服务须核实许可、费用和数据使用条件，M1核实账号、产品权限、数据规则和初步费用。');
}
{
 const s=page(14,'16 周实施计划','过程材料随实际任务更新，每两周形成可运行版本');
 table(s,'schedule',['时间','里程碑','主要交付'],[
  ['第 1–2 周','立项与早期验证','用户探索，片区选择，安卓／高德／定位／音频验证'],
  ['第 3–4 周','最小完整流程','商讨、路线、保存、安卓读取和到点播放'],
  ['第 5–10 周','核心功能迭代','完善约束、调整、版本与景点内容'],
  ['第 11–14 周','实地与集成完善','真机、弱网、接口失败、数据冲突及缺陷修复'],
  ['第 15–16 周','交付与总结','安卓安装包、Web访问、使用说明、演示和答辩'],
 ],[205,275,656],{height:430,size:23});
 notes(s,'第一版框架、导航方式、真实可投入时间和服务使用条件在M1确认。量化验收指标另定，不沿用旧稿阈值。');
}
{
 const s=page(15,'人力与验证预算','600 元仅为有条件的验证预留，不含高德年度许可；若许可适用，基础版公开价 5 万元／年。[P2]');
 text(s,'hours','人力排期假设：5 人 × 每周 6 小时 × 16 周 = 480 人时',72,165,1136,62,27,true,BLUE);
 table(s,'budget',['现金预留项目','金额（元）','控制方式'],[
  ['高德服务','100','仅用于满足适用条件的验证，不含年度许可'],
  ['模型调用','200','限制对话长度、并发与重试，记录用量'],
  ['TTS 与语音','50','预制并复用有权使用的讲解音频'],
  ['部署与存储','150','按演示规模配置，不预设学生资源永久免费'],
  ['实地核验','100','集中安排片区出行，记录实际支出'],
  ['合计','600','团队确认后执行，超额前调整方案'],
 ],[300,190,646],{top:252,height:366,size:22});
 notes(s,'600元为满足研究／测试条件时的初步验证预留，实际采购和完整部署预算另行核算。公开高德年度技术服务许可基础版50000元、高级版100000元，是否适用要按实际主体用途核实；如需购买，则现有预算不能覆盖，M1需调整集成、部署或范围。人时与所有分项为规划假设，实际投入按执行记录统计。',['P1','P2']);
}
{
 const s=page(16,'主要风险与应对');
 table(s,'risks',['风险','可能影响','第一版处理'],[
  ['数据或入口不准确','路线表面可行，现场无法执行','记录来源与时效，实地核验，未知项明确提示'],
  ['定位和音频集成','误触发、漏播或应用切换中断','前两周真机验证，前台限定，手动播放兜底'],
  ['约束冲突或模型失败','遗漏用户要求或无法生成方案','结构化状态、独立校验，无解时协商调整'],
  ['授权与费用超预期','接口不可用或投入超出承受范围','M1核查服务条件，监控用量，超限前调整'],
  ['版本与访问权限','旧版本覆盖、越权读取','保存版本、显式切换、服务端检查归属'],
 ],[275,350,511],{height:430,size:23});
 notes(s,'风险等级和应对详见建议书。定位轨迹及账号信息按最小必要处理；范围超出五人可投入时间时优先保障五个核心模块。');
}
{
 const s=page(17,'课程试用与后续反馈','本阶段不开展商业销售，不预测市场份额或销售收入');
 rows(s,[
  ['试用渠道','课程演示、组内联调和受邀目标用户任务体验。'],
  ['反馈内容','条件是否遗漏、调整是否清楚、现场步骤能否执行、讲解是否可靠。'],
  ['记录方式','使用匿名编号，保留任务条件、操作现象、问题和修订决定。'],
  ['扩展条件','五项核心功能稳定且有真实反馈后，再评估天气辅助、分享等候选能力。'],
 ],{gap:110,size:27});
 notes(s,'该页对应A-1市场营销计划的教学裁剪。未完成的体验与访谈不能写为满意度或效果证明。后续是否公开发布或商业化，需重新评估服务授权与相关适用要求。');
}
{
 const s=page(18,'立项结论与近期工作','项目方向明确，依赖条件通过早期验证后进入后续迭代');
 rows(s,[
  ['建议推进','按安卓应用、电脑 Web 和五项核心功能开展原型开发。'],
  ['M1 决策','确定片区、框架、导航方式、服务授权和实际投入安排。'],
  ['证据补充','按计划形成用户反馈、同任务竞品体验及真实设备与现场记录。'],
  ['范围控制','不以市场空白、零成本或成熟组件可用来代替项目可行性验证。'],
 ],{gap:110,size:27});
 notes(s,'立项建议供团队讨论，正式审批按课程流程办理。依据课程第03章、调查报告v1.2与建议书v1.2。成员信息补充后，团队按老师要求自行打包提交。');
}

await fs.mkdir(path.join(BUILD,'render'),{recursive:true});
for(let i=0;i<slides.length;i++){
 const blob=await p.export({slide:slides[i],format:'png',scale:1});
 await fs.writeFile(path.join(BUILD,'render',`slide-${String(i+1).padStart(2,'0')}.png`),new Uint8Array(await blob.arrayBuffer()));
 const layout=await slides[i].export({format:'layout'});
 await fs.writeFile(path.join(BUILD,'render',`slide-${String(i+1).padStart(2,'0')}.layout.json`),await layout.text());
}
const candidate=path.join(BUILD,'candidate.pptx');
await(await PresentationFile.exportPptx(p)).save(candidate);
const {finalizePresentation}=await import(pathToFileURL(path.join(SKILL,'container_tools/artifact_tool_utils.mjs')).href);
await fs.mkdir(path.join(BUILD,'final'),{recursive:true});
const runId=Date.now();
const finalPath=path.join(BUILD,'final',`verified-${runId}.pptx`);
const receiptPath=path.join(BUILD,`validation-${runId}.json`);
const result=await finalizePresentation({
 workspaceDir:WORKSPACE,candidatePath:candidate,finalPath,
 pythonExecutable:path.join(RUNTIME,'python/python.exe'),
 integrityValidatorPath:path.join(SKILL,'container_tools/inspect_presentation_package_integrity.py'),
 layoutValidatorPath:path.join(SKILL,'container_tools/inspect_presentation_layout_geometry.py'),
 explicitTotalSlideCount:18,
 layoutArgs:['--expected-slide-size-emu','12191695,6858000','--validate-bullet-geometry','--validate-heading-fit',...[2,5,6,8,9,12,13,14,15,16].flatMap(n=>['--require-native-table-slide',String(n)])],
 requiredNativeTableOwnerSlides:[2,5,6,8,9,12,13,14,15,16],
 fontPolicy:{basis:'design',families:[FONT]},
 verifyArtifactToolImport:true,
 receiptPath,
});
await fs.copyFile(finalPath,source);
await fs.copyFile(receiptPath,path.join(BUILD,'validation.json'));
console.log('FINAL_PPTX',source);
console.log('SOURCE_SHA256',sourceHash);
console.log('RENDERED_SLIDES',18);
console.log('VALIDATION',JSON.stringify({package:result.packageIntegrity?.status,layoutFindings:result.presentationLayout?.findingCount,importPassed:result.firstPartyImport?.passed,sha256:result.finalSha256}));
