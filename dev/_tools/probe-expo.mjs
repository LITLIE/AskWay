import { extractByRules } from '../askway-server/src/modules/dialog/rules-engine.ts';

const A = [
  '珠海渔女', '香炉湾沙滩', '城市阳台', '珠海大剧院（日月贝）', '野狸岛',
  '海滨泳场', '海滨公园', '海天公园', '海天公园沙滩', '景山公园',
  '珠海博物馆', '珠海规划展览馆', '菱角咀慢行系统', '爱情邮局（城市客厅）', '香山公园',
  '圆明新园', '九洲港', '珠海观光巴士（情侣路线）', '唐家湾古镇', '港珠澳大桥观景点',
].map((name) => ({ name }));

const input = '这周日上午10点，一家三口去珠海情侣路玩5小时，总共300块，想去世博馆和日月贝，不想走太多路';
console.log('输入:', input);
console.log('extractByRules =', JSON.stringify(extractByRules(input, A), null, 0));
