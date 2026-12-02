import React, { useState } from 'react';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage, type AdminSession } from './pages/AdminLoginPage';
import { ChatPage } from './pages/ChatPage';
import { LandingPage } from './pages/LandingPage';
import { ContactPage, PrivacyPage, SafetyPage, TermsPage } from './pages/PolicyPages';
import { QueuePage } from './pages/QueuePage';
import { SetupPage } from './pages/SetupPage';

function ChatMatchRouter() {
  const { route } = useApp();
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);

  const renderPage = () => {
    switch (route) {
      case '/setup':
        return <SetupPage />;
      case '/queue':
        return <QueuePage />;
      case '/chat':
        return <ChatPage />;
      case '/safety':
        return <SafetyPage />;
      case '/privacy':
        return <PrivacyPage />;
      case '/terms':
        return <TermsPage />;
      case '/contact':
        return <ContactPage />;
      case '/admin/login':
        return <AdminLoginPage onAuthenticated={setAdminSession} />;
      case '/admin':
        return (
          <AdminDashboardPage
            session={adminSession}
            onLogout={() => setAdminSession(null)}
          />
        );
      case '/':
      default:
        return <LandingPage />;
    }
  };

  return <Layout hideFooter={route === '/chat'}>{renderPage()}</Layout>;
}

export default function App() {
  return (
    <AppProvider>
      <ChatMatchRouter />
    </AppProvider>
  );
}
