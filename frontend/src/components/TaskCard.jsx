import { Calendar, Edit2, Trash2, User as UserIcon } from 'lucide-react';

const priorityStyles = {
  Low: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  Medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  High: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
};

export default function TaskCard({
  task,
  currentUser,
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const canModify =
    currentUser?.role === 'Admin' ||
    String(task.createdBy?._id) === String(currentUser?._id);

  const canChangeStatus =
    currentUser?.role !== 'User' ||
    canModify ||
    String(task.assignedTo?._id) === String(currentUser?._id);

  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', task._id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const formattedDate = task.dueDate
    ? new Date(task.dueDate).toLocaleDateString(undefined, { timeZone: 'UTC' })
    : null;

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const isOverdue =
    task.dueDate &&
    task.status !== 'Completed' &&
    task.dueDate.slice(0, 10) < todayStr;

  return (
    <div
      draggable={canChangeStatus}
      onDragStart={handleDragStart}
      className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-3.5 shadow-sm ${
        canChangeStatus ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-medium text-sm text-gray-900 dark:text-gray-100 leading-snug">
          {task.title}
        </h4>
        <span
          className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium ${
            priorityStyles[task.priority] || ''
          }`}
        >
          {task.priority}
        </span>
      </div>

      {task.description && (
        <p className="mt-1.5 text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
          {task.description}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
        {task.assignedTo && (
          <span className="inline-flex items-center gap-1">
            <UserIcon className="w-3.5 h-3.5" />
            {task.assignedTo.name}
          </span>
        )}
        {formattedDate && (
          <span
            className={`inline-flex items-center gap-1 ${
              isOverdue ? 'text-red-600 dark:text-red-400 font-medium' : ''
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            {formattedDate}
          </span>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
        <select
          value={task.status}
          disabled={!canChangeStatus}
          onChange={(e) => onStatusChange(task._id, e.target.value)}
          className="text-xs rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
        >
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>

        {canModify && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onEdit(task)}
              title="Edit task"
              className="p-1.5 rounded text-gray-500 hover:text-blue-600 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(task._id)}
              title="Delete task"
              className="p-1.5 rounded text-gray-500 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
