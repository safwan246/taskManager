const mongoose = require('mongoose');
const User = require('../models/User');

// Admin: paginated user list with optional role/search filters
const getUsers = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const { role, search } = req.query;

    const filter = {};
    if (role && ['Admin', 'Manager', 'User'].includes(role)) {
      filter.role = role;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      users,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load users', error: err.message });
  }
};

// List users the current user is allowed to assign tasks to
const getAssignableUsers = async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'Manager') {
      filter = { role: { $in: ['User', 'Manager'] } };
    } else if (req.user.role === 'User') {
      filter = { _id: req.user._id };
    }

    const users = await User.find(filter)
      .select('name email role')
      .sort({ name: 1 });

    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load assignable users', error: err.message });
  }
};

// Admin: update a user's role
const updateUserRole = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const { role } = req.body;
    if (!['Admin', 'Manager', 'User'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    if (req.params.id === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update role', error: err.message });
  }
};

// Admin: delete a user
const deleteUser = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (req.params.id === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete user', error: err.message });
  }
};

module.exports = {
  getUsers,
  getAssignableUsers,
  updateUserRole,
  deleteUser,
};
