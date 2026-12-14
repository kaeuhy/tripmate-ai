import { Navigate, Route, Routes } from 'react-router-dom';

import { TripPlannerPage } from '@/pages/trip-planner/page';

// URL 파라미터(:tripId)로 여행 세션을 관리 (Nginx SPA try_files 라우팅과도 그대로 연결)
export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/trips/osaka-demo" replace />} />
      <Route path="/trips/:tripId" element={<TripPlannerPage />} />
      <Route path="*" element={<Navigate to="/trips/osaka-demo" replace />} />
    </Routes>
  );
}
