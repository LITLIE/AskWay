import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './components/MainLayout';
import PlanPage from './features/plan/PlanPage';
import TripsPage from './features/trips/TripsPage';
import DiscoverPage from './features/discover/DiscoverPage';
import CommunityPage from './features/community/CommunityPage';
import MePage from './features/me/MePage';
import AdminPage from './features/admin/AdminPage';

/**
 * App —— 路由与全局布局壳。
 *
 * 路由：
 *   /plan   规划工作台（对话 + 条件卡片 + 行程方案）
 *   /trips  我的行程（版本列表 / 详情 / 保存）
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Navigate to="/discover" replace />} />
        <Route path="discover" element={<DiscoverPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="me" element={<MePage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="*" element={<Navigate to="/plan" replace />} />
      </Route>
    </Routes>
  );
}
