"use client";

import { useState, useEffect, useCallback } from "react";

interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export function UsersClient() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/users");
    const data = await res.json();
    setUsers(data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleDelete(id: string) {
    await fetch(`/api/users/${id}`, { method: "DELETE" });
    setDeleteConfirm(null);
    load();
  }

  if (loading) {
    return <p className="text-sm text-gray-500">Loading users...</p>;
  }

  return (
    <div className="space-y-4">
      {/* User list */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
        {users.length === 0 ? (
          <p className="px-6 py-8 text-sm text-gray-400 text-center">No users yet. Add one below.</p>
        ) : (
          users.map((user) => (
            <div key={user.id} className="flex items-center gap-4 px-5 py-4">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900">{user.name}</div>
                <div className="text-xs text-gray-500">{user.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setEditingUser(user); setShowCreate(false); }}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Edit
                </button>
                {deleteConfirm === user.id ? (
                  <span className="flex items-center gap-1.5 text-xs">
                    <span className="text-red-600">Delete?</span>
                    <button
                      onClick={() => handleDelete(user.id)}
                      className="text-red-600 font-medium hover:underline"
                    >
                      Yes
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(null)}
                      className="text-gray-500 hover:underline"
                    >
                      No
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setDeleteConfirm(user.id)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Edit form */}
      {editingUser && (
        <UserForm
          key={editingUser.id}
          initial={editingUser}
          onSave={async (data) => {
            await fetch(`/api/users/${editingUser.id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            });
            setEditingUser(null);
            load();
          }}
          onCancel={() => setEditingUser(null)}
          title="Edit User"
        />
      )}

      {/* Create form */}
      {!editingUser && !showCreate && (
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          + Add User
        </button>
      )}

      {!editingUser && showCreate && (
        <UserForm
          onSave={async (data) => {
            await fetch("/api/users", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            });
            setShowCreate(false);
            load();
          }}
          onCancel={() => setShowCreate(false)}
          title="New User"
          requirePassword
        />
      )}
    </div>
  );
}

interface UserFormProps {
  initial?: { name: string; email: string };
  onSave: (data: { name: string; email: string; password: string }) => Promise<void>;
  onCancel: () => void;
  title: string;
  requirePassword?: boolean;
}

function UserForm({ initial, onSave, onCancel, title, requirePassword }: UserFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !email) { setError("Name and email are required."); return; }
    if (requirePassword && !password) { setError("Password is required."); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, email, password });
    } catch {
      setError("An error occurred. Please try again.");
      setSaving(false);
    }
  }

  const inputCls = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <form onSubmit={handleSubmit} className="bg-blue-50 border border-blue-200 rounded-xl p-5 space-y-4">
      <div className="text-sm font-semibold text-blue-800">{title}</div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Name</label>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Password {!requirePassword && <span className="text-gray-400">(leave blank to keep unchanged)</span>}
        </label>
        <input
          className={inputCls}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={requirePassword ? "Set a password" : "New password (optional)"}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
