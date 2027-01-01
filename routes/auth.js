const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { verifyToken, allowRoles, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

function sanitizePackageFee(value) {
  if (value === '' || value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isNaN(num) ? 0 : num;
}

function sanitizeStudentDetails(details) {
  if (!Array.isArray(details)) return details;
  return details.map((detail) => {
    const entry = {
      subjectName: String(detail?.subjectName || '').trim(),
      packageFee: sanitizePackageFee(detail?.packageFee)
    };
    if (detail?.joiningDate) {
      entry.joiningDate = detail.joiningDate;
    }
    return entry;
  });
}

function sanitizeTeacherDetails(details) {
  if (!Array.isArray(details)) return details;
  return details.map((detail) => {
    const entry = {
      subjectName: String(detail?.subjectName || '').trim(),
      packageFee: sanitizePackageFee(detail?.packageFee)
    };
    if (detail?.startDate) {
      entry.startDate = detail.startDate;
    }
    const rawStudentId = detail?.studentId == null ? '' : String(detail.studentId).trim();
    if (rawStudentId) {
      if (!mongoose.Types.ObjectId.isValid(rawStudentId)) {
        const err = new Error('Invalid student selected in teacher details.');
        err.statusCode = 400;
        throw err;
      }
      entry.studentId = rawStudentId;
    }
    return entry;
  });
}

router.post('/register', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const { name, email, password, role, studentDetails, teacherDetails, timezone } = req.body;

    if (req.user.role === 'subadmin' && !['teacher', 'student'].includes(role)) {
      return res.status(403).json({ error: 'Sub Admins can only create teacher or student accounts' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userPayload = { name, email, password: hashedPassword, role };
    if (role === 'student' && Array.isArray(studentDetails) && studentDetails.length > 0) {
      userPayload.studentDetails = sanitizeStudentDetails(studentDetails);
    }
    if (role === 'teacher' && Array.isArray(teacherDetails) && teacherDetails.length > 0) {
      userPayload.teacherDetails = sanitizeTeacherDetails(teacherDetails);
    }
    if (timezone) {
      userPayload.timezone = timezone;
    }
    const newUser = new User(userPayload);
    await newUser.save();
    res.status(201).json({ message: 'User created successfully', user: newUser });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'User not found' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Incorrect password' });

    const token = jwt.sign(
      { id: user._id, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ message: 'Login successful', token, role: user.role, name: user.name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Return current user info
router.get('/me', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id, 'name email role profilePicture studentDetails timezone');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ id: user._id, name: user.name, email: user.email, role: user.role, profilePicture: user.profilePicture, studentDetails: user.studentDetails, timezone: user.timezone });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update current user info
router.put('/profile', verifyToken, async (req, res) => {
  try {
    const { name, email, password, profilePicture } = req.body;

    // Find the user
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Check if email is being updated and if it's already taken
    if (email && email !== user.email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) return res.status(400).json({ error: 'Email already in use' });
      user.email = email;
    }

    if (name) user.name = name;

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      user.password = hashedPassword;
    }

    if (profilePicture !== undefined) user.profilePicture = profilePicture;

    await user.save();

    res.json({
      message: 'Profile updated successfully',
      user: { id: user._id, name: user.name, email: user.email, role: user.role, profilePicture: user.profilePicture }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin/Subadmin edit user
router.put('/edit/:id', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const { name, email, password, studentDetails, teacherDetails, timezone, enrollmentStatus } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (req.user.role === 'subadmin' && !['teacher', 'student'].includes(user.role)) {
      return res.status(403).json({ error: 'Sub Admins can only edit teacher or student accounts' });
    }

    if (email && email !== user.email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) return res.status(400).json({ error: 'Email already in use' });
      user.email = email;
    }

    if (name) user.name = name;

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      user.password = hashedPassword;
    }

    if (studentDetails !== undefined) user.studentDetails = sanitizeStudentDetails(studentDetails);
    if (teacherDetails !== undefined) user.teacherDetails = sanitizeTeacherDetails(teacherDetails);
    if (timezone !== undefined) user.timezone = timezone;
    if (enrollmentStatus !== undefined) {
      if (!['active', 'stopped', 'left'].includes(enrollmentStatus)) {
        return res.status(400).json({ error: 'Invalid enrollment status.' });
      }
      user.enrollmentStatus = enrollmentStatus;
    }

    await user.save();
    res.json({ message: 'User updated successfully' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

router._helpers = { sanitizeStudentDetails, sanitizeTeacherDetails };

module.exports = router;
