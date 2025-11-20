const express = require('express');
const router = express.Router();
const db = require('../models'); // Adjust if you use a different DB setup

// POST /api/borrow-requests
router.post('/', async (req, res) => {
  const {
    user_id,
    borrower_name,
    borrower_department,
    borrower_contact,
    borrower_email,
    borrow_date,
    return_date,
    purpose,
    items // [{ equipment_id, quantity }]
  } = req.body;

  if (!user_id || !borrower_name || !borrow_date || !return_date || !purpose || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const t = await db.sequelize.transaction();
  try {
    // 1. Insert borrow request
    const borrowRequest = await db.BorrowRequest.create({
      user_id,
      borrower_name,
      borrower_department,
      borrower_contact,
      borrower_email,
      borrow_date,
      return_date,
      purpose,
      status: 'borrowed'
    }, { transaction: t });

    // 2. Insert borrowed items and movements
    const borrowedItems = [];
    for (const item of items) {
      const borrowedItem = await db.BorrowedItem.create({
        borrow_request_id: borrowRequest.id,
        equipment_id: item.equipment_id,
        quantity: item.quantity
      }, { transaction: t });
      borrowedItems.push(borrowedItem);

      // 3. Insert equipment movement
      await db.EquipmentMovement.create({
        equipment_id: item.equipment_id,
        movement_type: 'borrowed',
        borrow_request_id: borrowRequest.id,
        movement_date: new Date(),
        employee_id: user_id,
        status: 'active',
        project_id: null
      }, { transaction: t });

      // 4. Decrement equipment stock
      await db.Equipment.increment(
        { quantity: -item.quantity },
        { where: { id: item.equipment_id }, transaction: t }
      );
    }

    // 5. Log activity (optional)
    await db.ActivityLog.create({
      user_id,
      action: 'borrow',
      message: `${borrower_name} borrowed ${items.length} equipment(s) on ${borrow_date}`,
      timestamp: new Date()
    }, { transaction: t });

    await t.commit();
    res.status(201).json({ borrowRequest, borrowedItems });
  } catch (error) {
    await t.rollback();
    console.error('Error creating borrow request:', error);
    res.status(500).json({ error: 'Failed to create borrow request' });
  }
});

module.exports = router; 