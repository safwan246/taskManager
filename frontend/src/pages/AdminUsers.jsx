import Navbar from '../components/Navbar';
import UsersPanel from '../components/UsersPanel';

export default function AdminUsers() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <UsersPanel />
      </main>
    </div>
  );
}
