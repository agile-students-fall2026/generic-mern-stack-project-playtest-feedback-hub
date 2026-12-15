import { demoRecovery } from './api/auth.js'
import MainPage from './pages/MainPage.jsx';
import SessionHome from './pages/SessionHome.jsx'
import SignInPage from './pages/SignInPage.jsx'
import SignUpPage from './pages/SignUpPage.jsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from './pages/ResetPasswordPage.jsx'
import ScanPage from './ptScanPage.jsx'
import FeedBackPage from './ptFeedBackPage.jsx'
import { Routes, Route } from 'react-router-dom'
import SuccessPage from './pages/SuccessPage/SuccessPage.jsx'
import PlaytesterHub from './pages/PlaytesterHub.jsx'
import FeedbackHistory from './pages/FeedbackHistory.jsx'
import AccountPage from './pages/AccountPage.jsx'
import DeveloperHub from './pages/DeveloperHub.jsx'
import MyProjects from './pages/MyProjects.jsx'
import AddProject from './pages/AddProject.jsx'
import QrDisplay from './pages/QrDisplay.jsx'
import FeedbackList from './pages/FeedbackList.jsx'
import DeveloperFeedbackHistory from './pages/DeveloperFeedbackHistory.jsx'
import ViewFeedback from './pages/ViewFeedback.jsx'
import Explore from './pages/Explore.jsx'
import ProjectPage from './pages/ProjectPage.jsx'

function App() {
    return (
        <Routes>
            <Route path="/" element={<MainPage />} />
            <Route path="/home" element={<SessionHome />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            {demoRecovery && <Route path="/signin/forgot-password" element={<ForgotPasswordPage />} />}
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/playtester" element={<PlaytesterHub />} />
            <Route path="/scan" element={<ScanPage />} />
            <Route path="/feedback" element={<FeedBackPage />} />
            <Route path="/feedback/success" element={<SuccessPage />} />
            <Route path="/feedback-history" element={<FeedbackHistory />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/developer" element={<DeveloperHub />} />
            <Route path="/developer/feedback-history" element={<DeveloperFeedbackHistory />} />
            <Route path="/developer/feedback/:feedbackId" element={<ViewFeedback />} />
            <Route path="/projects" element={<MyProjects />} />
            <Route path="/projects/new" element={<AddProject />} />
            <Route path="/projects/:projectId" element={<ProjectPage />} />
            <Route path="/projects/:projectId/qr" element={<QrDisplay />} />
            <Route path="/projects/:projectId/feedback" element={<FeedbackList />} />
            <Route path="/explore" element={<Explore />} />
        </Routes>
    )
}

export default App
