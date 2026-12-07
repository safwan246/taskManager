const mongoose = require('mongoose');
const Task = require('../models/Task');
const User = require('../models/User');
const { sendTaskEmail } = require('../config/mailer');

const populateTask = (query) =>
  query
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email role');

const escapeHtml = (str = '') =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const emitToTaskAudience = (io, event, payload, task, extraUserIds = []) => {
  if (!io) return;

  const rooms = new Set(['staff']);
  if (task.createdBy?._id) rooms.add(`user:${task.createdBy._id}`);
  else if (task.createdBy) rooms.add(`user:${task.createdBy}`);

  if (task.assignedTo?._id) rooms.add(`user:${task.assignedTo._id}`);
  else if (task.assignedTo) rooms.add(`user:${task.assignedTo}`);

  for (const id of extraUserIds) {
    if (id) rooms.add(`user:${id}`);
  }

  io.to([...rooms]).emit(event, payload);
};

// Validate whether the current user can assign a task to targetUserId
const resolveAssignee = async (currentUser, targetUserId) => {
  if (currentUser.role === 'User') {
    if (targetUserId && String(targetUserId) !== String(currentUser._id)) {
      return { error: 'Users can only assign tasks to themselves', status: 403 };
    }
    return { user: currentUser };
  }

  if (!targetUserId) {
    return { user: null };
  }

  if (!mongoose.isValidObjectId(targetUserId)) {
    return { error: 'Invalid assignee user ID', status: 400 };
  }

  const target = await User.findById(targetUserId).select('name email role');
  if (!target) {
    return { error: 'Assigned user not found', status: 404 };
  }

  if (currentUser.role === 'Manager' && target.role === 'Admin') {
    return { error: 'Managers cannot assign tasks to Admins', status: 403 };
  }

  return { user: target };
};

const notifyTaskEvent = async (task, actionLabel, actorId) => {
  const recipients = new Set();

  if (task.assignedTo?.email && String(task.assignedTo._id) !== String(actorId)) {
    recipients.add(task.assignedTo.email);
  }
  if (task.createdBy?.email && String(task.createdBy._id) !== String(actorId)) {
    recipients.add(task.createdBy.email);
  }

  const dueText = task.dueDate ? new Date(task.dueDate).toDateString() : 'Not set';

  for (const email of recipients) {
    await sendTaskEmail({
      to: email,
      subject: `Task ${actionLabel}: ${task.title}`,
      text: `Task "${task.title}" was ${actionLabel.toLowerCase()}.\nStatus: ${task.status}\nPriority: ${task.priority}\nDue Date: ${dueText}`,
      html: `
        <p>Task <strong>${escapeHtml(task.title)}</strong> was ${actionLabel.toLowerCase()}.</p>
        <ul>
          <li><strong>Status:</strong> ${escapeHtml(task.status)}</li>
          <li><strong>Priority:</strong> ${escapeHtml(task.priority)}</li>
          <li><strong>Due Date:</strong> ${escapeHtml(dueText)}</li>
        </ul>
      `,
    });
  }
};

// GET /api/tasks?page=1&limit=15&status=&priority=&assignedTo=&search=&sortBy=createdAt&order=desc
const getTasks = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const { status, priority, assignedTo, search, sortBy, order } = req.query;

    const filter = {};

    // Regular users only see tasks assigned to them or created by them
    if (req.user.role === 'User') {
      filter.$or = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
    }

    if (status && ['Pending', 'In Progress', 'Completed'].includes(status)) {
      filter.status = status;
    }

    if (priority && ['Low', 'Medium', 'High'].includes(priority)) {
      filter.priority = priority;
    }

    if (assignedTo && req.user.role !== 'User') {
      if (!mongoose.isValidObjectId(assignedTo)) {
        return res.status(400).json({ message: 'Invalid assignedTo filter' });
      }
      filter.assignedTo = assignedTo;
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      const searchCond = [{ title: regex }, { description: regex }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'dueDate'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const sortOrder = order === 'asc' ? 1 : -1;

    const total = await Task.countDocuments(filter);
    const tasks = await populateTask(
      Task.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit)
    );

    res.json({
      tasks,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load tasks', error: err.message });
  }
};

// POST /api/tasks
const createTask = async (req, res) => {
  try {
    const { title, description, status, priority, dueDate, assignedTo } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Task title is required' });
    }

    const assigneeCheck = await resolveAssignee(req.user, assignedTo);
    if (assigneeCheck.error) {
      return res.status(assigneeCheck.status).json({ message: assigneeCheck.error });
    }

    const task = await Task.create({
      title: title.trim(),
      description: description ? description.trim() : '',
      status: ['Pending', 'In Progress', 'Completed'].includes(status) ? status : 'Pending',
      priority: ['Low', 'Medium', 'High'].includes(priority) ? priority : 'Medium',
      dueDate: dueDate || null,
      assignedTo: assigneeCheck.user ? assigneeCheck.user._id : null,
      createdBy: req.user._id,
    });

    const populated = await populateTask(Task.findById(task._id));

    emitToTaskAudience(req.app.get('io'), 'task:created', populated, populated);
    notifyTaskEvent(populated, 'Assigned', req.user._id).catch((e) =>
      console.error('Notification error:', e.message)
    );

    res.status(201).json({ task: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create task', error: err.message });
  }
};

// PUT /api/tasks/:id
const updateTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid task ID' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isCreator = String(task.createdBy) === String(req.user._id);
    if (req.user.role !== 'Admin' && !isCreator) {
      return res.status(403).json({ message: 'You can only edit tasks you created' });
    }

    const { title, description, status, priority, dueDate, assignedTo } = req.body;
    const previousAssignee = task.assignedTo ? String(task.assignedTo) : null;

    if (title !== undefined) {
      if (!title.trim()) {
        return res.status(400).json({ message: 'Task title cannot be empty' });
      }
      task.title = title.trim();
    }

    if (description !== undefined) task.description = description.trim();
    if (status && ['Pending', 'In Progress', 'Completed'].includes(status)) {
      task.status = status;
    }
    if (priority && ['Low', 'Medium', 'High'].includes(priority)) {
      task.priority = priority;
    }
    if (dueDate !== undefined) task.dueDate = dueDate || null;

    if (assignedTo !== undefined) {
      const assigneeCheck = await resolveAssignee(req.user, assignedTo);
      if (assigneeCheck.error) {
        return res.status(assigneeCheck.status).json({ message: assigneeCheck.error });
      }
      task.assignedTo = assigneeCheck.user ? assigneeCheck.user._id : null;
    }

    await task.save();
    const populated = await populateTask(Task.findById(task._id));

    emitToTaskAudience(
      req.app.get('io'),
      'task:updated',
      populated,
      populated,
      previousAssignee ? [previousAssignee] : []
    );

    const newAssignee = populated.assignedTo ? String(populated.assignedTo._id) : null;
    const actionLabel = newAssignee && newAssignee !== previousAssignee ? 'Assigned' : 'Updated';
    notifyTaskEvent(populated, actionLabel, req.user._id).catch((e) =>
      console.error('Notification error:', e.message)
    );

    res.json({ task: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update task', error: err.message });
  }
};

// PATCH /api/tasks/:id/status (drag-and-drop or quick status update)
const updateTaskStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid task ID' });
    }

    const { status } = req.body;
    if (!['Pending', 'In Progress', 'Completed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid task status' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isCreator = String(task.createdBy) === String(req.user._id);
    const isAssignee = task.assignedTo && String(task.assignedTo) === String(req.user._id);

    if (req.user.role === 'User' && !isCreator && !isAssignee) {
      return res.status(403).json({ message: 'You can only update your own assigned tasks' });
    }

    task.status = status;
    await task.save();

    const populated = await populateTask(Task.findById(task._id));

    emitToTaskAudience(req.app.get('io'), 'task:updated', populated, populated);
    notifyTaskEvent(populated, 'Updated', req.user._id).catch((e) =>
      console.error('Notification error:', e.message)
    );

    res.json({ task: populated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update status', error: err.message });
  }
};

// DELETE /api/tasks/:id
const deleteTask = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid task ID' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isCreator = String(task.createdBy) === String(req.user._id);
    if (req.user.role !== 'Admin' && !isCreator) {
      return res.status(403).json({ message: 'You can only delete tasks you created' });
    }

    const taskSnapshot = {
      createdBy: task.createdBy,
      assignedTo: task.assignedTo,
    };

    await task.deleteOne();

    emitToTaskAudience(
      req.app.get('io'),
      'task:deleted',
      { _id: String(task._id) },
      taskSnapshot
    );

    res.json({ message: 'Task deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete task', error: err.message });
  }
};

module.exports = {
  getTasks,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
};
