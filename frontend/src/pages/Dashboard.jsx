import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { LayoutGrid, List, Plus, RefreshCw, Edit2, Trash2 } from 'lucide-react';
import api, { API_BASE_URL } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import TaskBoard from '../components/TaskBoard';
import TaskModal from '../components/TaskModal';

export default function Dashboard() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState('board');

  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');

  const [assignableUsers, setAssignableUsers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [liveNotice, setLiveNotice] = useState('');
  const noticeTimer = useRef(null);

  const filtersRef = useRef({
    search,
    statusFilter,
    priorityFilter,
    assigneeFilter,
  });
  filtersRef.current = { search, statusFilter, priorityFilter, assigneeFilter };

  const canSeeTask = (task) => {
    if (!user) return false;
    if (user.role === 'Admin' || user.role === 'Manager') return true;
    return (
      String(task.assignedTo?._id) === String(user._id) ||
      String(task.createdBy?._id) === String(user._id)
    );
  };

  const matchesActiveFilters = (task) => {
    const f = filtersRef.current;
    if (f.statusFilter && task.status !== f.statusFilter) return false;
    if (f.priorityFilter && task.priority !== f.priorityFilter) return false;
    if (f.assigneeFilter && String(task.assignedTo?._id) !== f.assigneeFilter) {
      return false;
    }
    if (f.search.trim()) {
      const q = f.search.trim().toLowerCase();
      const inTitle = task.title?.toLowerCase().includes(q);
      const inDesc = task.description?.toLowerCase().includes(q);
      if (!inTitle && !inDesc) return false;
    }
    return true;
  };

  const fetchTasks = async (overrideFilters) => {
    setLoading(true);
    const activeSearch =
      overrideFilters?.search !== undefined ? overrideFilters.search : search;
    const activeStatus =
      overrideFilters?.statusFilter !== undefined
        ? overrideFilters.statusFilter
        : statusFilter;
    const activePriority =
      overrideFilters?.priorityFilter !== undefined
        ? overrideFilters.priorityFilter
        : priorityFilter;
    const activeAssignee =
      overrideFilters?.assigneeFilter !== undefined
        ? overrideFilters.assigneeFilter
        : assigneeFilter;
    const activeSort =
      overrideFilters?.sortBy !== undefined ? overrideFilters.sortBy : sortBy;
    const activePage =
      overrideFilters?.page !== undefined ? overrideFilters.page : page;

    try {
      const { data } = await api.get('/tasks', {
        params: {
          page: activePage,
          limit: 15,
          search: activeSearch.trim() || undefined,
          status: activeStatus || undefined,
          priority: activePriority || undefined,
          assignedTo: activeAssignee || undefined,
          sortBy: activeSort,
          order: activeSort === 'dueDate' ? 'asc' : 'desc',
        },
      });
      setTasks(data.tasks);
      setTotal(data.total);
      setPages(data.pages);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignableUsers = async () => {
    try {
      const { data } = await api.get('/users/assignable');
      setAssignableUsers(data.users);
    } catch (err) {
      console.error('Failed to load users:', err);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [page, statusFilter, priorityFilter, assigneeFilter, sortBy]);

  useEffect(() => {
    if (user) {
      fetchAssignableUsers();
    }
  }, [user]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!user || !token) return;

    const socket = io(API_BASE_URL, {
      auth: { token },
    });

    const showNotice = (msg) => {
      setLiveNotice(msg);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setLiveNotice(''), 3500);
    };

    socket.on('task:created', (task) => {
      if (!canSeeTask(task) || !matchesActiveFilters(task)) return;
      setTasks((prev) => {
        if (prev.some((t) => t._id === task._id)) return prev;
        setTotal((count) => count + 1);
        return [task, ...prev];
      });
      showNotice(`New task: ${task.title}`);
    });

    socket.on('task:updated', (task) => {
      const visible = canSeeTask(task) && matchesActiveFilters(task);
      setTasks((prev) => {
        const exists = prev.some((t) => t._id === task._id);
        if (!visible) {
          if (exists) setTotal((count) => Math.max(count - 1, 0));
          return exists ? prev.filter((t) => t._id !== task._id) : prev;
        }
        if (!exists) setTotal((count) => count + 1);
        return exists
          ? prev.map((t) => (t._id === task._id ? task : t))
          : [task, ...prev];
      });
      showNotice(`Updated: ${task.title} (${task.status})`);
    });

    socket.on('task:deleted', ({ _id }) => {
      setTasks((prev) => {
        const exists = prev.some((t) => t._id === _id);
        if (exists) setTotal((count) => Math.max(count - 1, 0));
        return prev.filter((t) => t._id !== _id);
      });
      showNotice('A task was deleted');
    });

    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      socket.disconnect();
    };
  }, [user]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchTasks({ page: 1 });
  };

  const hasFilters = Boolean(
    search.trim() || statusFilter || priorityFilter || assigneeFilter
  );

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setAssigneeFilter('');
    setSortBy('createdAt');
    setPage(1);
    fetchTasks({
      search: '',
      statusFilter: '',
      priorityFilter: '',
      assigneeFilter: '',
      sortBy: 'createdAt',
      page: 1,
    });
  };

  const handleSaveTask = async (payload) => {
    try {
      if (editingTask) {
        const { data } = await api.put(`/tasks/${editingTask._id}`, payload);
        setTasks((prev) =>
          prev.map((t) => (t._id === editingTask._id ? data.task : t))
        );
      } else {
        const { data } = await api.post('/tasks', payload);
        setTasks((prev) => {
          if (prev.some((t) => t._id === data.task._id)) return prev;
          setTotal((count) => count + 1);
          return [data.task, ...prev];
        });
      }
      setEditingTask(null);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save task');
      throw err;
    }
  };

  const handleStatusChange = async (taskId, newStatus) => {
    const previousTasks = tasks;
    setTasks((prev) =>
      prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      const { data } = await api.patch(`/tasks/${taskId}/status`, {
        status: newStatus,
      });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? data.task : t)));
    } catch (err) {
      setTasks(previousTasks);
      alert(err.response?.data?.message || 'Could not update status');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Delete this task?')) return;
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks((prev) => {
        const exists = prev.some((t) => t._id === taskId);
        if (exists) setTotal((count) => Math.max(count - 1, 0));
        return prev.filter((t) => t._id !== taskId);
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete task');
    }
  };

  const openCreateModal = () => {
    if (user?.role !== 'User') fetchAssignableUsers();
    setEditingTask(null);
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    if (user?.role !== 'User') fetchAssignableUsers();
    setEditingTask(task);
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
                {user?.role === 'Admin'
                  ? 'All Tasks'
                  : user?.role === 'Manager'
                  ? 'Team Tasks'
                  : 'My Tasks'}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Showing {tasks.length} of {total} tasks
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-0.5">
                <button
                  onClick={() => setViewMode('board')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium ${
                    viewMode === 'board'
                      ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Board
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium ${
                    viewMode === 'list'
                      ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
              </div>

              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm font-medium bg-blue-600 text-white hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                New Task
              </button>
            </div>
          </div>

          {liveNotice && (
            <div className="px-3.5 py-2 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-300">
              {liveNotice}
            </div>
          )}

          {/* Filters */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-3 flex flex-wrap items-center gap-2.5"
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or description..."
              className="flex-1 min-w-[180px] rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-sm"
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-sm"
            >
              <option value="">All Priority</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>

            {user?.role !== 'User' && (
              <select
                value={assigneeFilter}
                onChange={(e) => {
                  setAssigneeFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-sm"
              >
                <option value="">All Assignees</option>
                {assignableUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-sm"
            >
              <option value="createdAt">Newest First</option>
              <option value="updatedAt">Recently Updated</option>
              <option value="dueDate">Due Date</option>
            </select>

            <button
              type="submit"
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-gray-900 dark:bg-gray-700 text-white hover:bg-gray-800"
            >
              Filter
            </button>

            {hasFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-1.5 rounded-md text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={() => fetchTasks()}
              title="Refresh"
              className="p-1.5 rounded-md border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </form>

          {loading ? (
            <div className="py-12 text-center text-sm text-gray-500">
              Loading tasks...
            </div>
          ) : viewMode === 'board' ? (
            <TaskBoard
              tasks={tasks}
              currentUser={user}
              onEdit={openEditModal}
              onDelete={handleDeleteTask}
              onStatusChange={handleStatusChange}
            />
          ) : (
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300">
                  <tr>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Assignee</th>
                    <th className="px-4 py-3 font-medium">Priority</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Due Date</th>
                    <th className="px-4 py-3 font-medium">Updated</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                  {tasks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        No tasks match your filters.
                      </td>
                    </tr>
                  ) : (
                    tasks.map((task) => {
                      const canModify =
                        user?.role === 'Admin' ||
                        String(task.createdBy?._id) === String(user?._id);
                      const canChangeStatus =
                        user?.role !== 'User' ||
                        canModify ||
                        String(task.assignedTo?._id) === String(user?._id);

                      return (
                        <tr
                          key={task._id}
                          className="hover:bg-gray-50 dark:hover:bg-gray-800/40"
                        >
                          <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">
                            {task.title}
                          </td>
                          <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                            {task.assignedTo?.name || 'Unassigned'}
                          </td>
                          <td className="px-4 py-3">{task.priority}</td>
                          <td className="px-4 py-3">
                            <select
                              value={task.status}
                              disabled={!canChangeStatus}
                              onChange={(e) =>
                                handleStatusChange(task._id, e.target.value)
                              }
                              className="rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-xs disabled:opacity-60"
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                            {task.dueDate
                              ? new Date(task.dueDate).toLocaleDateString(undefined, {
                                  timeZone: 'UTC',
                                })
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                            {new Date(task.updatedAt).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canModify && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => openEditModal(task)}
                                  className="p-1.5 rounded text-gray-500 hover:text-blue-600"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTask(task._id)}
                                  className="p-1.5 rounded text-gray-500 hover:text-red-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {pages > 1 && (
            <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400">
              <span>
                Page {page} of {pages}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <TaskModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleSaveTask}
        initialTask={editingTask}
        assignableUsers={assignableUsers}
        currentUser={user}
      />
    </div>
  );
}
