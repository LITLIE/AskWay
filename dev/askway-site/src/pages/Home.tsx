import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CooperationCallout, Eyebrow } from '../components/Shared';
import JourneyStage from '../components/JourneyStage';
import ImmersiveShowcase from '../components/ImmersiveShowcase';
import CoastalOpening from '../components/CoastalOpening';
export default function Home(){
  return <>
    <CoastalOpening/>
    <ImmersiveShowcase compact/>
    <JourneyStage compact/>
    <section className="partners-preview"><div className="container"><div className="section-head" data-reveal><Eyebrow>合作方向</Eyebrow><div><h2>一起探索城市。</h2><p>从一条街区路线、一段景点讲解或一次旅宿体验开始。</p></div></div><div className="partner-grid">
      {[{n:'01',title:'城市内容共建',english:'STORIES OF A CITY',focus:'content',text:'让景点、讲解与城市故事，进入一段可被体验的旅程。'},{n:'02',title:'城市体验试点',english:'A PLACE TO BEGIN',focus:'destination',text:'从单片区、小范围的场景出发，共同核实与改进游览体验。'},{n:'03',title:'目的地服务衔接',english:'CONNECT THE EXPERIENCE',focus:'hospitality',text:'探索酒店、目的地服务与城市出游安排之间的连接。'}].map(item=><Link key={item.n} to={'/cooperation/?focus='+item.focus+'#contact'} className="partner-card"><div><span>{item.n}</span><ArrowUpRight size={22} strokeWidth={1.4} aria-hidden="true"/></div><span className="partner-english">{item.english}</span><h3>{item.title}</h3><p>{item.text}</p></Link>)}
    </div></div></section>
    <CooperationCallout/>
  </>;
}
