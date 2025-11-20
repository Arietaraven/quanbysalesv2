const express = require('express');
const router = express.Router();
const { supabase } = require('../supabaseClient'); // Adjust import as needed

// POST /api/users - Admin creates a user
router.post('/', async (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  try {
    // 1. Create user in Supabase Auth (admin)
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) {
      console.error('[Supabase Admin CreateUser Error]:', error);
      return res.status(400).json({ error: error.message });
    }

    // 2. Insert profile in users table
    const { error: profileError } = await supabase
      .from('users')
      .insert([{ id: data.user.id, first_name: firstName, last_name: lastName, email }]);
    if (profileError) {
      console.error('[Supabase Insert Profile Error]:', profileError);
      return res.status(400).json({ error: profileError.message });
    }

    res.json({ success: true, user: data.user });
  } catch (err) {
    console.error('[Unhandled Error in /api/users]:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router; 