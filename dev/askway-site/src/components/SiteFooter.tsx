import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from './Brand';
import { asset, site } from '../site';
export default function SiteFooter() {
  return <footer className="site-footer"><div className="container">
    <div className="footer-top"><div><Brand/><p>从心之所向，<br/>到脚下的旅程。</p></div>
      <div className="footer-links"><span>探索问途</span><Link to="/experience/">旅程体验</Link><Link to="/product/">产品体验</Link><Link to="/product/#demo">交互演示</Link><Link to="/product/#download">软件下载</Link><Link to="/about/">关于问途</Link></div>
      <div className="footer-links"><span>一起出发</span><Link to="/cooperation/">合作方向</Link><a href={'mailto:'+site.email}>{site.email}<ArrowUpRight size={15} aria-hidden="true"/></a></div>
    </div>
    <div className="footer-bottom"><span>© 2026 问途 AskWay</span><span>以珠海为起点 · 公开参考资料与受控旅程体验。</span>
      <details className="asset-credits"><summary>影像署名</summary><div><p>珠海大剧院摄影由 Charlie fong、钉钉提供。《海岸之间》以原图裁切、调色并合成夕阳、水面与光迹，采用 CC BY-SA 4.0 许可。野狸岛摄影由 Vmenkov 提供，采用 CC BY-SA 3.0 许可。</p><a href={asset('cinematic/film.json')} target="_blank" rel="noreferrer">短片来源与许可<ArrowUpRight size={14} aria-hidden="true"/></a><a href={import.meta.env.BASE_URL + 'asset-credits.json'} target="_blank" rel="noreferrer">全部素材署名<ArrowUpRight size={14} aria-hidden="true"/></a></div></details>
    </div>
  </div></footer>;
}
