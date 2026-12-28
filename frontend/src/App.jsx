import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminLayout from "./components/AdminLayout";
import RecognitionPage from "./pages/RecognitionPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import OverviewPage from "./pages/admin/OverviewPage";
import GesturesPage from "./pages/admin/GesturesPage";
import DatasetCollectionPage from "./pages/admin/DatasetCollectionPage";
import DatasetManagementPage from "./pages/admin/DatasetManagementPage";
import ModelTrainingPage from "./pages/admin/ModelTrainingPage";
import ModelEvaluationPage from "./pages/admin/ModelEvaluationPage";
import ModelVersionsPage from "./pages/admin/ModelVersionsPage";
import TrainingHistoryPage from "./pages/admin/TrainingHistoryPage";
import AdminProfilePage from "./pages/admin/AdminProfilePage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RecognitionPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute requiredRole="ADMIN">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="gestures" element={<GesturesPage />} />
            <Route path="collect" element={<DatasetCollectionPage />} />
            <Route path="dataset" element={<DatasetManagementPage />} />
            <Route path="training" element={<ModelTrainingPage />} />
            <Route path="evaluation" element={<ModelEvaluationPage />} />
            <Route path="versions" element={<ModelVersionsPage />} />
            <Route path="history" element={<TrainingHistoryPage />} />
            <Route path="profile" element={<AdminProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
