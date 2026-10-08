import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './components/MainLayout';
import PlanPage from './features/plan/PlanPage';
import TripsPage from './features/trips/TripsPage';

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
        <Route index element={<Navigate to="/plan" replace />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="trips" element={<TripsPage />} />
        <Route path="*" element={<Navigate to="/plan" replace />} />
      </Route>
    </Routes>
  );
}
