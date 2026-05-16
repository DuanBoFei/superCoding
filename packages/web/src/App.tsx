import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/layout/Layout.js';

function ChatView() {
  return <div className="p-8 text-gray-700">Chat</div>;
}

function NotFound() {
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-gray-300">404</h1>
        <p className="mt-4 text-lg text-gray-500">Page not found</p>
      </div>
    </div>
  );
}

export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<ChatView />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
