import { UsersClient } from "./users-client";

export default function UsersPage() {
  return (
    <div className="p-8 max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Users</h1>
        <p className="text-sm text-gray-500 mt-1">Manage who can log in to Campaign Tracker.</p>
      </div>
      <UsersClient />
    </div>
  );
}
