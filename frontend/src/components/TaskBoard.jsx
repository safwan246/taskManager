import { useState } from 'react';
import TaskCard from './TaskCard';

const COLUMNS = [
  { key: 'Pending', label: 'Pending', dot: 'bg-gray-400' },
  { key: 'In Progress', label: 'In Progress', dot: 'bg-blue-500' },
  { key: 'Completed', label: 'Completed', dot: 'bg-green-500' },
];

export default function TaskBoard({
  tasks,
  currentUser,
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const [dragOverCol, setDragOverCol] = useState(null);

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData('text/plain');
    if (!taskId) return;

    const draggedTask = tasks.find((t) => t._id === taskId);
    if (draggedTask && draggedTask.status !== targetStatus) {
      onStatusChange(taskId, targetStatus);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {COLUMNS.map((col) => {
        const columnTasks = tasks.filter((t) => t.status === col.key);
        const isOver = dragOverCol === col.key;

        return (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.key);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col.key)}
            className={`rounded-lg border p-3 min-h-[340px] transition-colors ${
              isOver
                ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                : 'border-gray-200 dark:border-gray-800 bg-gray-100/70 dark:bg-gray-900/40'
            }`}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {col.label}
                </h3>
              </div>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 px-2 py-0.5 rounded-full border border-gray-200 dark:border-gray-700">
                {columnTasks.length}
              </span>
            </div>

            <div className="space-y-3">
              {columnTasks.length === 0 ? (
                <p className="text-xs text-center text-gray-400 dark:text-gray-500 py-8 border border-dashed border-gray-300 dark:border-gray-700 rounded-md">
                  Drop a task here
                </p>
              ) : (
                columnTasks.map((task) => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    currentUser={currentUser}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onStatusChange={onStatusChange}
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
