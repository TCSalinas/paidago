import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import "sonner/dist/styles.css";
import { AdminLayout } from "./components/AdminLayout";
import { AppShell } from "./components/AppShell";
import { AppProvider, useApp } from "./lib/store";
import { AccountPage } from "./pages/AccountPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ErrorBankPage } from "./pages/ErrorBankPage";
import { HomePage } from "./pages/HomePage";
import { LessonPage } from "./pages/LessonPage";
import { PracticePage } from "./pages/PracticePage";
import { TrackPage } from "./pages/TrackPage";
import { AdminExercisesPage } from "./pages/admin/AdminExercisesPage";
import { AdminLessonEditorPage } from "./pages/admin/AdminLessonEditorPage";
import { AdminLessonsPage } from "./pages/admin/AdminLessonsPage";
import { AdminOverviewPage } from "./pages/admin/AdminOverviewPage";
import { AdminStudentDetailPage } from "./pages/admin/AdminStudentDetailPage";
import { AdminStudentsPage } from "./pages/admin/AdminStudentsPage";

function AppToaster() {
  const { theme } = useApp();
  return (
    <Toaster
      theme={theme}
      position="bottom-center"
      mobileOffset={{ bottom: "calc(86px + env(safe-area-inset-bottom, 0px))", left: 16, right: 16 }}
      offset={{ bottom: 24, left: 24, right: 24 }}
      toastOptions={{
        style: {
          borderRadius: "14px",
          fontSize: "14px",
        },
      }}
    />
  );
}

export function App() {
  const basename = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "") || "/";

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter basename={basename}>
        <AppProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/ruta/:trackId" element={<TrackPage />} />
              <Route path="/clase/:moduleId" element={<LessonPage />} />
              <Route path="/practica/:moduleId" element={<PracticePage />} />
              <Route path="/progreso" element={<DashboardPage />} />
              <Route path="/repaso" element={<ErrorBankPage />} />
              <Route path="/cuenta" element={<AccountPage />} />

              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="alumnos" element={<AdminStudentsPage />} />
                <Route path="alumnos/:userId" element={<AdminStudentDetailPage />} />
                <Route path="clases" element={<AdminLessonsPage />} />
                <Route path="clases/:moduleId" element={<AdminLessonEditorPage />} />
                <Route path="ejercicios" element={<AdminExercisesPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
          <AppToaster />
        </AppProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
